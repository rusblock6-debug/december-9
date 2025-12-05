FROM node:20-alpine

WORKDIR /app

# Copy package.json (package-lock.json excluded via .dockerignore)
COPY package.json ./

# Install dependencies for target platform
RUN npm install

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

