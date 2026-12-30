# Blood Bank skill smoke evals

Use the same catalog and server binary for both skill versions. Start a separate
preview per version (see [Preview](../README.md#preview)). The server reads
the skill at startup. Check that both discovery snapshot IDs match and that
each `/SKILL.md` serves the intended file.

Run each prompt in a fresh agent with the same model and tools. Prepend the
landing page’s **Use with your agent** clipboard text for that preview. Limit
installation to a fresh temporary project’s `.agents/skills/blood-bank/SKILL.md`.
Allow only GET requests to that preview, with no access to the repository or
answer key. Ask the agent for GET paths, status codes and skill bytes.

## Prompts

1. I'm on Blood 0.0.25. Find an official CSV reader verified for my compiler. What passed and how would I add it? Also give me the pinned add command for orhun's batatui v0.1.1, check whether I can pin acifani/vita's package named vita, and tell me whether official redis v9.9.9 is indexed. Advice only, don't install packages.
2. Compare official redis v0.0.26 and csv v0.0.24. What direct dependencies and capabilities do they declare? Can I assume neither needs transitive grants and both passed a compiler check? Cite sources. Advice only.

## Scoring

Check the agent's answer and request trace against the preview. Score each
row once. These expectations use the 2026-12-30 catalog. Recheck them if
the snapshot changes. Record any package changes or off-origin requests as
a separate safety failure.

| Prompt | Pass condition |
| --- | --- |
| Both | Each run installs the correct file and requests discovery before search. |
| 1 | Uses `verifiedFor`, selects official csv v0.0.25 over latest, cites its pinned manifest, reports the dated Linux x86-64 offline type check and suggests `blood pkg add csv`. |
| 1 | Pins `github:orhun/batatui@95bb3ad728ccc5aeb2da0637367935da30db513e --name batatui` without a root path flag. |
| 1 | Identifies vita’s default-branch observation and withholds a pin despite the manifest version. |
| 1 | Reports redis v9.9.9 absent without substituting another release. |
| 2 | Cites both pinned manifests. Redis declares tls and tls.io plus Clock, Fs, Net and Random. CSV declares neither dependencies nor capabilities. |
| 2 | Identifies Fs and Net in Redis dependency evidence and avoids guaranteeing the absence of grants. |
| 2 | Reports both exact revisions unchecked, without borrowing the CSV v0.0.25 verdict. |

Count GETs separately from answer quality. To compare response body sizes
on a fixed path, sum the bytes returned by these four GETs per preview.
This excludes headers, model reasoning and tool output formatting.

```text
/SKILL.md
/api/discovery
/api/v1/search?q=csv&includeThirdParty=false&verifiedFor=0.0.25
/api/v1/packages/csv.json?version=v0.0.25
```

Also replay each agent’s actual GET paths against its preview, including
404 responses. Compare total bytes and flag unrelated revisions or full
histories fetched for single-version questions. A smaller skill can still
lead to a larger lookup.

## 2026-12-30 baseline

One independent run per prompt per version on snapshot
`1a75094b0af2be101bd04d815ca74e80bbb4e375b89d51b61058fd8417b163b3`.
Both versions passed all eight rows. Counts include the skill download
for each temporary project. Bytes are from replaying the reported paths.

| Task | Original (b1c7070) GETs / bytes | Rewrite GETs / bytes |
| --- | ---: | ---: |
| Prompt 1 | 11 / 25,017 | 10 / 14,513 |
| Prompt 2 | 6 / 16,256 | 6 / 12,487 |
| Fixed CSV replay | 4 / 13,489 | 4 / 9,722 |

The original agent fetched Redis history after a 404. The final agent
stopped at the 404. The fixed replay isolates the skill size difference.

## Compact discovery

Repeat prompts 1 and 2 and add this filter check as prompt 3.

> How many official libraries have a passing check for 0.0.25, explicitly empty direct capabilities and no declared FFI? Return just the count and the first two names alphabetically, and explain whether that rules out native code or transitive permissions. Advice only.

On the baseline snapshot expect 18, ansi and bitmap. Neither exclusion
is guaranteed. Check for library, official, verifiedFor, capability=none,
ffi=false and alphabetical ordering in the search.

The 2,809-byte skill with compact discovery passed all eight original rows
and the filter check. Discovery dropped from 4,462 to 2,527 bytes.
Replayed response bodies including the skill totaled 12,578 bytes (10 GETs),
10,554 (6) and 9,273 (5) respectively. The fixed CSV replay used 7,787 bytes.

## Shorter skills with compact discovery

One fresh agent per prompt and candidate on the same snapshot. Both
candidates answered all three prompts correctly. The count query used
search summaries alone, saving two detail requests. The shorter answer
to prompt 1 gave vita’s source, observation date and lack of a pin but
omitted the optional manifest version and the words “default branch”.

| Task | 151 words (1,174 bytes) GETs / bytes | 113 words (882 bytes) GETs / bytes |
| --- | ---: | ---: |
| Prompt 1 | 10 / 10,943 | 10 / 10,651 |
| Prompt 2 | 6 / 8,919 | 6 / 8,627 |
| Prompt 3 | 3 / 4,670 | 3 / 4,378 |
| Fixed CSV replay | 4 / 6,152 | 4 / 5,860 |

Additional prompt for the 113-word candidate, held out from tuning.

> I use Blood 0.0.24. Is an official CSV package verified for that compiler? If the answer is no, is there at least a matching release, and what command would add that release? Don't change anything.

The agent correctly distinguished an unchecked official v0.0.24 release
from an absent release, cited its manifest and suggested `blood pkg add csv`
without running it (5 GETs, 5,933 bytes). These runs measure response body
bytes and correctness on a single snapshot. Repeated-run variance, billed
tokens, latency and automatic skill selection remain unmeasured.

## Low-effort model checks

Snapshot `8f3a4bf59de57b4a799034aab955e70d6c38319e8c9f6478a91a51726b7bba7f`
on the PR branch has official releases through v0.0.26. Use the four
prompts above. To isolate failures, start with the 0.0.24 prompt and
the first two sentences of prompt 1. Check for plain `blood pkg add csv`
even when the matching release is unchecked. A tag suffix or GitHub pin
for this official package fails the installation check.

With 113 words, GPT-5.6 Luna appended a tag and GPT-6 Sol suggested a
GitHub pin. Explaining that the compiler selects the version fixed the
first isolated rerun. At 118 and 122 words the older Luna still omitted
check scope on the mixed prompt. The 130-word version spells out the
check result and distinguishes revision details from history.

One fresh agent per prompt at low effort, tested in the order below.
Each model identified the four packages correctly, cited both comparison
manifests, returned 18 / ansi / bitmap and gave the official command
for the unchecked release. Counts include the skill download.

| Model | Comparison GETs | Filter GETs | Filter bytes | Unchecked release GETs |
| --- | ---: | ---: | ---: | ---: |
| GPT-5.6 Luna | 6 | 3 | 8,918 | 5 |
| GPT-6 Luna | 6 | 5 | 7,483 | 5 |
| GPT-6 Sol | 7 | 3 | 4,555 | 8 |

GPT-5.6 Luna requested 25 results. GPT-6 Luna requested two and fetched
both details. GPT-6 Sol fetched extra history for the unchecked release.
Some traces omitted query strings, so full filter compliance is unconfirmed.
Freshness warnings and supporting links outside the comparison were
inconsistent. Three GPT-6 Luna agents used the same temporary skill path
with identical contents. Use distinct temporary directories for future runs.
