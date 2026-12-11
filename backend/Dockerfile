FROM node:22-alpine AS builder
WORKDIR /app

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci

COPY shared ./shared
COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src
RUN npm --prefix backend run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev

COPY shared ./shared
COPY --from=builder /app/backend/dist ./backend/dist

EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
