# Runs only inside the isolated guest. No build, link or package execution.
umask 077
ulimit -c 0
ulimit -n 128
ulimit -u 64
ulimit -f 131072
export HOME
HOME=$(mktemp -d)
mkdir "$HOME/work"
cd "$HOME/work"

member() {
    local archive="/tmp/$1.tgz" digest=$2 root=$3 path=$4 dst=$5 name=$6
    local prefix="$root${path:+/$path}"
    echo "$digest  $archive" | sha256sum -c -
    gzip -dc "$archive" > ../source.tar
    tar -tvf ../source.tar "$prefix" | awk 'substr($0,1,1) !~ /^[-d]$/ {exit 1} END {if (NR>4096 || !NR) exit 1}'
    tar -tf ../source.tar "$prefix" | awk '/[^a-zA-Z0-9_.\/-]|(^|\/)\.\.?(\/|$)|^\// {exit 1}'
    mkdir "../stage-$dst"
    tar -xf ../source.tar -C "../stage-$dst" --no-same-owner --no-same-permissions --keep-old-files "$prefix"
    mv "../stage-$dst/$prefix" "$dst"
    local file="$dst/package.blood"
    grep -Fq "name: \"$name\"" "$file"
    # Preserve the production sources and runtime permissions. Only exclude
    # files explicitly left out of the upstream production batch.
    if grep -q 'Batch { name: "tests"' "$file"; then
        for suffix in _tests _bench; do
            if grep 'exclude:' "$file" | grep -Fq "\"${path:+$path/}*$suffix.blood\""; then
                find "$dst" -maxdepth 1 -type f -name "*$suffix.blood" -exec mv -t "../stage-$dst" -- {} +
            fi
        done
    fi
    find "$dst" -maxdepth 1 -type f -name '*.blood' ! -name package.blood -print -quit | grep -q .
    sed -i -E '/^ *test_deps: *\[ *$/,/^ *\]/d; /^ *test_deps:|^ *test_caps:|^ *toolchain:|^ *Batch \{ name: "tests"/d; s/, source: \.Blood//g' "$file"
    sed -i "/Batch {/s|\"${path:+$path/}\\*|\"$dst/*|g" "$file"
}

link_git() {
    local file="$1/package.blood"
    grep -Fq "name: \"$2\", source: .Git { url: \"https://github.com/$3.git\", tag: \"$4\", path: \"$5\" }" "$file"
    sed -i "/name: \"$2\"/s/, source: [.]Git { [^}]* }//" "$file"
}

check_library() {
    mkdir control
    echo 'Package { name: "bank_control", caps: [] }' > control/package.blood
    echo 'namespace bank_control' > control/main.blood
    echo 'pub fn check_control(v: MissingType) -> bool { true }' >> control/main.blood
    blood pkg lock --offline
    [[ $(tr -d '[:space:]' < package.lock) == 'Lock{deps:[]}' ]]
    status=0
    blood check --offline || status=$?
    [[ $status == 1 ]]
    sed -i 's/MissingType/u64/' control/main.blood
    status=0
    blood check --offline > ../diagnostics 2>&1 || status=$?
    if [[ $status == 1 ]]; then
        # Only attribute errors to a staged production member. A failure in
        # the control, SDK, or harness must still stop without a verdict.
        if grep -Eq 'lib0/[^ ]+[.]blood:[0-9]+' ../diagnostics; then exit 21; fi
        if grep -Eq '^\[check\] rejected .* at lib[1-9][0-9]*/[^ ]+[.]blood:[0-9]+:' ../diagnostics; then exit 24; fi
        exit 23
    fi
    [[ $status == 0 ]]
}
