FROM node:22-bookworm-slim

WORKDIR /app

# 先安装依赖（包含构建期 TypeScript / Tailwind）
COPY package.json package-lock.json ./
RUN npm ci

# 复制源码并构建生产产物（敏感文件已由 .dockerignore 排除）
COPY . .
RUN npm run build && mkdir -p /app/data

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/app/data

EXPOSE 3000
VOLUME ["/app/data"]

CMD ["npm", "run", "start"]
