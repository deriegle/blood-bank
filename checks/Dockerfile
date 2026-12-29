FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
WORKDIR /sdk
COPY sdk.tgz .
RUN echo '0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84  sdk.tgz' | sha256sum -c - && tar -xzf sdk.tgz && /sdk/blood --version
USER 10001:10001
ENV HOME=/tmp PATH="/sdk:${PATH}"
WORKDIR /tmp
