FROM node:22-alpine AS builder
WORKDIR /app

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci

COPY backend/ ./backend/
RUN npm --prefix backend run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev

COPY --from=builder /app/backend/dist ./backend/dist
COPY frontend/ ./frontend/
COPY supabase/ ./supabase/

EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
