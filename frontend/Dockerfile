FROM node:22-alpine AS builder
WORKDIR /app

COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend ci

COPY frontend ./frontend
RUN npm --prefix frontend run build

FROM nginx:1.27-alpine
RUN mkdir -p /etc/nginx/templates
COPY frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY frontend/nginx-entrypoint.sh /nginx-entrypoint.sh
RUN sed -i 's/\r$//' /nginx-entrypoint.sh && chmod +x /nginx-entrypoint.sh
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
CMD ["/bin/sh", "/nginx-entrypoint.sh"]
