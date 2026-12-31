# The built web app, served by Caddy (Caddyfile).
#   docker build --build-arg STRIPE_PUBLISHABLE_KEY=pk_test_... -t flowpay/web-app:dev .

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Made to be public: it ends up in the browser. The secret key never comes here.
ARG STRIPE_PUBLISHABLE_KEY
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist/flowpay-frontend/browser /srv
