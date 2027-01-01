#!/usr/bin/env bash
# Print up to three missing stable releases, oldest first. A bounded response
# must overlap the indexed history so an outage cannot silently skip a gap.
set -euo pipefail
curl -q -fsS --retry 2 --proto '=https' --max-time 30 --max-filesize 8388608 \
  'https://api.github.com/repos/anomalyco/blood/releases?per_page=25' |
jq -rs --slurpfile catalog data/catalog.json '
  def stable: type == "string" and test("^v(0|[1-9][0-9]{0,8})([.](0|[1-9][0-9]{0,8})){2}\\z");
  def version: .[1:] | split(".") | map(tonumber);
  ([$catalog[0].packages[] | select(.official and .repo == "anomalyco/blood")
    | .versions[].tag | select(stable)] | unique | sort_by(version)) as $known |
  if length != 1 or (.[0]|type) != "array" or ($known|length)==0 then error("Invalid release feed or catalog") else .[0] end |
  [ .[] | select(.draft == false and .prerelease == false and .published_at != null)
    | .tag_name | select(stable) ] | unique | sort_by(version) as $tags |
  if (any($tags[]; IN($known[])) | not) then error("Blood release history does not overlap the catalog") else
    ($tags - $known) | map(select(version > ($known[0]|version))) | .[:3][]
  end
'
