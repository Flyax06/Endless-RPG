# Dockerfile for Endless RPG with persistence
FROM node:20-alpine

WORKDIR /app

# Install dependencies first
COPY package.json ./
RUN npm install --only=production

# Copy app code
COPY server.js ./
COPY public ./public

# Ensure data directory exists
RUN mkdir -p /app/data

ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.js"]
