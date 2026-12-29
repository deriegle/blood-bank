FROM ubuntu:24.04 AS build
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl git gcc libc6-dev
WORKDIR /sdk
RUN curl -fsSL --retry 3 https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz -o blood.tar.gz \
 && echo '0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84  blood.tar.gz' | sha256sum -c - \
 && tar -xzf blood.tar.gz && ./blood --version
ENV PATH="/sdk:${PATH}"
WORKDIR /app
COPY workspace.blood package.blood package.lock ./
COPY pkg/components/ pkg/components/
RUN blood pkg fetch
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends clang lld
COPY *.blood ./
RUN blood build -o bank

FROM ubuntu:24.04
WORKDIR /app
COPY --from=build /app/bank ./
COPY web/ web/
COPY skills/blood-bank/SKILL.md skills/blood-bank/
COPY data/catalog.json data/census.json data/endpoints.json data/
USER 10001
RUN ./bank verify
EXPOSE 8080
CMD ["./bank", "container"]
