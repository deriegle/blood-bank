FROM ubuntu:26.04 AS build
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl git gcc libc6-dev
WORKDIR /sdk
RUN curl -fsSL --retry 3 https://github.com/anomalyco/blood/releases/download/v0.0.29/blood-0.0.29-linux-x86_64.tar.gz -o blood.tar.gz \
 && echo '9b79537d6096747979ea1d63d92a14aacd4a041ab8e1b4c6e8e74329ab421083  blood.tar.gz' | sha256sum -c - \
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
