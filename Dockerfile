# Stage 1: Build da aplicação Angular (gera a pasta dist/)
FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
ARG BUILD_CONFIG=development
RUN npx ng build --configuration ${BUILD_CONFIG}

# Stage 2: Nginx servindo os arquivos estáticos de dist/
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/church-lite-frontend/browser /usr/share/nginx/html/church-lite
RUN if [ ! -f /usr/share/nginx/html/church-lite/index.html ] && [ -f /usr/share/nginx/html/church-lite/index.dev.html ]; then \
      cp /usr/share/nginx/html/church-lite/index.dev.html /usr/share/nginx/html/church-lite/index.html; \
    fi

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
