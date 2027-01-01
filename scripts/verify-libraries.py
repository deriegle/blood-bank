#!/usr/bin/env python3
"""Reconcile the reviewed catalog. No credential or network access in plan mode."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys

PILOT = Path('checks/daytona')
STATE = Path('.wrangler/daytona')
REPORTS = ['data/official-checks.json', 'data/community-checks.json']


def read(file):
    return json.loads(Path(file).read_text())


def run(*args, cwd=None):
    return subprocess.check_output(args, cwd=cwd, text=True).strip()


def pilot(*args):
    return run((STATE / 'pilot').resolve(), *args, cwd=PILOT)


def version(text):
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', text):
        raise ValueError('Invalid version')
    return tuple(map(int, text.split('.')))


def inventory(audit, catalog, allowed):
    by_id = {r['id']: r for r in audit['rows']}
    releases = Counter()
    batches = {}
    blocked = []
    for p in catalog['packages']:
        ident = p['id']
        if not p['official'] and ident not in allowed:
            continue
        row = by_id[ident]
        if not row['eligible'] or row['stale'] or row['excluded']:
            blocked.append(ident)
            continue
        if p['official']:
            for rev in p['versions']:
                tag = rev['tag']
                if tag.startswith('v') and version(tag[1:]) >= (0, 0, 25):
                    releases[tag[1:]] += 1
        else:
            pin = next(v for v in p['versions'] if v.get('probe', {}).get('archive_sha256'))
            if pin['tag'] != p['versions'][0]['tag']:
                print('Review new revision before use:', ident, p['versions'][0]['tag'])
            batches[ident] = p['repo'] if pin['probe'].get('library') else ident
    # A filtered-out target may also be a transitive input to a batch. Fail closed.
    if blocked or set(batches) != set(allowed):
        raise ValueError('Resolve ineligible targets or dependencies before running: ' +
                         ', '.join(sorted(set(blocked) | (set(allowed)-set(batches)))))
    return releases, batches


class Budget:
    def __init__(self, maximum, daily):
        self.maximum, self.daily, self.used = maximum, daily, 0

    def reserve(self):
        if (STATE / 'pending').exists():
            raise RuntimeError('Inspect pending Daytona cleanup before resuming')
        day = datetime.now(timezone.utc).date().isoformat()
        ledger = STATE / ('attempts-' + day)
        spent = int(ledger.read_text()) if ledger.exists() else 0
        if self.used >= self.maximum or spent >= self.daily:
            print('Budget exhausted. Rerun on this checkout to resume.', file=sys.stderr)
            raise SystemExit(3)
        # Charge before provisioning, including interrupted or failed attempts.
        tmp = ledger.with_suffix('.tmp')
        tmp.write_text(str(spent + 1))
        tmp.replace(ledger)
        self.used += 1


def drain(kind, compiler, batches, budget):
    def queue():
        return json.loads(pilot('queue', kind, compiler))
    remaining = queue()
    while remaining:
        if kind == 'official':
            args = ['batch', 'official', compiler]
        else:
            target = batches[remaining[0]]
            args = ['live', 'community', target, '--max-vms', '1', compiler]
        budget.reserve()
        try:
            pilot(*args)
        except subprocess.CalledProcessError as err:
            if err.returncode != 3:
                raise
        after = queue()
        progressed = after < remaining if kind == 'official' else set(after) < set(remaining)
        if not progressed:
            raise RuntimeError('No progress. Inspect the runner before resuming.')
        remaining = after


def publish_reports():
    reports = [pilot('export', kind)+'\n' for kind in ('official','community')]
    original = [Path(f).read_bytes() for f in REPORTS]
    try:
        for path, text in zip(REPORTS, reports):
            tmp = STATE / Path(path).name
            tmp.write_text(text)
            tmp.replace(path)
        run('./bank', 'verify')
    except BaseException:
        for path, data in zip(REPORTS, original):
            Path(path).write_bytes(data)
        raise


def check_main():
    if run('git','branch','--show-current') != 'main':
        raise ValueError('Use a dedicated checkout on main for paid work')
    head = run('git','rev-parse','HEAD')
    if head != run('git','ls-remote','origin','refs/heads/main').split()[0]:
        raise ValueError('Update main first')
    paths = run('git','status','--porcelain','--untracked-files=all')
    for line in paths.splitlines():
        name = line.strip().split(' ',1)[-1]
        if name not in REPORTS + ['checks/daytona/releases.json'] and not re.fullmatch(
                r'checks/daytona/results/\d+\.\d+\.\d+\.results\.json',name):
            raise ValueError('Unexpected worktree change: '+name)
    if run('git','diff','--cached','--name-only'):
        raise ValueError('Unexpected staged files')
    return head


def propose(head, compilers, used):
    if check_main() != head:
        raise ValueError('Base changed during verification')
    if not run('git','status','--porcelain'):
        return
    branch = 'checks/libraries-'+head[:12]
    files = REPORTS + ['checks/daytona/releases.json']
    for v in compilers:
        file = PILOT/'results'/(v+'.results.json')
        if file.exists():
            files.append(str(file))
    changes = []
    for file in REPORTS:
        prior = json.loads(run('git','show','HEAD:'+file))
        for r in read(file):
            if r not in prior:
                changes.append(f"- {r['id']} @ {r['sha']} · Blood {r['compiler']} · {r['status']}")
    body = (f'Offline Linux x86-64 type checks only. {used} VM attempts this invocation. '
            f'{len(changes)} new or changed results. Review pins and the full evidence diff.\n\n'
            + '\n'.join(changes[:200]))
    run('git','switch','-c',branch)
    run('git','add','--',*files)
    run('git','commit','-m','Update library compatibility evidence')
    run('git','push','-u','origin',branch)
    print(run('gh','pr','create','--base','main','--head',branch,
              '--title','Update library compatibility evidence','--body',body))
    run('git','switch','main')


def reconcile(args):
    budget = Budget(args.max_vms,args.daily_limit)
    if args.max_vms:
        head = check_main()
        if run('gh','pr','list','--base','main','--state','open','--json','headRefName',
               '--jq','.[]|select(.headRefName|startswith("checks/libraries-"))|.headRefName'):
            print('Compatibility PR already pending')
            return
    run('node','scripts/catalog/main.mjs')
    releases, batches = inventory(read('dist/catalog-audit.json'), read('data/catalog.json'),
                                  read(PILOT/'allowlist.json'))
    pinned = {'0.0.28'} | {r['compiler'] for r in read(PILOT/'releases.json')}
    compilers = sorted(releases,key=version)
    if not pinned.issubset(releases):
        raise ValueError('Pinned release missing from catalog')
    print('VM ceiling for this run:', budget.maximum, '· daily ceiling:', budget.daily)
    for v in compilers:
        if v not in pinned:
            print(f'Blood {v} needs SDK and source pins · {releases[v]} official libraries · '
                  f'{len(batches)} reviewed community libraries')
            if not args.max_vms:
                continue
            pilot('pin-indexed',v)
        groups = json.loads(pilot('queue','official',v))
        pending = json.loads(pilot('queue','community',v)) if version(v)>=(0,0,29) else []
        print(f'Blood {v} · {groups} official groups and {len(pending)} community checks pending')
    if not args.max_vms:
        print('Plan only · zero VMs · no credentials')
        return
    for v in compilers:
        drain('official',v,batches,budget)
    for v in compilers:
        if version(v)>=(0,0,29):
            drain('community',v,batches,budget)
    publish_reports()
    print('Verified reports. VM attempts:',budget.used)
    if args.pr:
        propose(head,compilers,budget.used)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--max-vms',type=int,default=0,choices=range(13))
    parser.add_argument('--daily-limit',type=int,default=0,choices=range(13))
    parser.add_argument('--pr',action='store_true')
    args = parser.parse_args()
    if args.max_vms > args.daily_limit or (args.pr and not args.max_vms):
        parser.error('PR mode needs a positive VM budget. Set a daily limit at least as large.')
    os.umask(0o077)
    STATE.mkdir(parents=True,exist_ok=True)
    with (STATE/'reconcile.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX | fcntl.LOCK_NB)
        reconcile(args)
