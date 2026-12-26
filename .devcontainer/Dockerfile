FROM mcr.microsoft.com/devcontainers/java:1-21-bookworm

# Celluloid uses npm.
# Remove the unused Yarn repository before installing features.
USER root
RUN rm -f /etc/apt/sources.list.d/yarn.list /etc/apt/sources.list.d/yarn.sources
