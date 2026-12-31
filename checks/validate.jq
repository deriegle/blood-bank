def hash: type=="string" and test("^[0-9a-f]{64}$");
def revision: type=="string" and test("^[0-9a-f]{40}$");
def verdict:
  type=="object" and
  (keys == ["checked_at","compiler","harness","id","lock_sha256","platform","sha","status"]) and
  (.id|type=="string" and test("^([a-z]{1,32}|gh-[0-9]+-[0-9a-f]{16})$")) and
  (.sha|revision) and
  (.checked_at|fromdateiso8601|. > 0 and . < now + 300) and
  (.platform=="linux-x86_64") and
  (.compiler=="0.0.25") and
  (.lock_sha256|hash) and (.harness|hash) and
  (.status|IN("passed","resolution_failed","compiler_failed","timeout","infrastructure_error","unchecked"));
if type=="array" and length<=25 and all(.[]; verdict) and (unique_by(.id)|length)==length
then sort_by(.id)
else error("invalid compatibility report")
end
