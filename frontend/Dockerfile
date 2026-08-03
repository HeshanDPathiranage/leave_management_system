# Build stage
FROM node:20-alpine AS build

WORKDIR /app

# Install dependencies
COPY frontend/package.json ./
RUN npm install

# Copy code
COPY frontend/ ./

# Accept build arguments for environment variables
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

# Build client bundle
RUN npm run build

# Production server stage
FROM nginx:alpine

# Copy built assets
COPY --from=build /app/dist /usr/share/nginx/html

# Copy nginx config
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
