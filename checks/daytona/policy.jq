def closed:
  .block_all == true and (.allow_cidrs | length == 0) and
  (.allow_domains | length == 0) and (.passthrough_domains | length == 0) and
  .outbound_proxy == null;
.status == "applied" and .error == null and
(.desired_revision | type == "number") and .desired_revision == .applied_revision and
(.desired | closed) and (.applied | closed)
