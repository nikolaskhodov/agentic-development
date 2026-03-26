# Use an active LTS Node version
FROM node:22-slim

# Install git (crucial for both CLIs to understand your codebase)
RUN apt-get update && apt-get install -y \
    git \
    make \
    build-essential \
    python3
RUN rm -rf /var/lib/apt/lists/*

# Install Gemini and Claude Code CLIs globally
RUN npm install -g @google/gemini-cli @anthropic-ai/claude-code pnpm

RUN mkdir /new_home
RUN chmod 777 /new_home

# Set the default working directory
WORKDIR /workspace

# Keep the container alive for interactive commands
CMD ["bash"]