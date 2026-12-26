FROM mcr.microsoft.com/devcontainers/java:1-21-bookworm

USER root

# Remove unused Yarn repository.
RUN rm -f /etc/apt/sources.list.d/yarn.list \
    /etc/apt/sources.list.d/yarn.sources

# Install Git Large File Storage for repository compatibility.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git-lfs \
    && rm -rf /var/lib/apt/lists/*