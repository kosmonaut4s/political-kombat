FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY src ./src

# Starts as root only to hand a fresh volume over to `node`, see leaveRoot in src/index.js.
EXPOSE 8080

CMD ["node", "src/index.js"]
