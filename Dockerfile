FROM ubuntu:26.04 AS build
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl git gcc libc6-dev
WORKDIR /sdk
RUN curl -fsSL --retry 3 https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-x86_64.tar.gz -o blood.tar.gz \
 && echo '6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b  blood.tar.gz' | sha256sum -c - \
 && tar -xzf blood.tar.gz && ./blood --version
ENV PATH="/sdk:${PATH}"
WORKDIR /app
COPY workspace.blood package.blood package.lock ./
COPY records/package.blood records/
COPY indexer/package.blood indexer/
COPY tools/package.blood tools/
RUN blood pkg fetch
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends clang lld
COPY *.blood ./
COPY records/*.blood records/
# Blood loads every workspace member. Only bank.main ships in the runtime image.
COPY indexer/*.blood indexer/
COPY tools/*.blood tools/
RUN blood build bank.main -o bank

FROM ubuntu:26.04
WORKDIR /app
COPY --from=build /app/bank ./
COPY web/ web/
# Blood creates the optional CI fingerprint with owner-only permissions.
RUN if [ -f web/release.txt ]; then chmod 0644 web/release.txt; fi
COPY skills/blood-bank/SKILL.md skills/blood-bank/
COPY data/catalog.json data/census.json data/endpoints.json data/checks.json data/official-checks.json data/community-checks.json data/
USER 10001
RUN ./bank verify
EXPOSE 8080
CMD ["./bank", "container"]
