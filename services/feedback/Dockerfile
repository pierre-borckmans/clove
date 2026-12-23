# clove's feedback service: Node runs the TypeScript directly, no build step.
# Railway: root directory services/feedback.
FROM node:24-alpine
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY src ./src
USER node
CMD ["node", "src/main.ts"]
