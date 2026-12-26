FROM node:22
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV PORT=3000
EXPOSE 3000
# Not root: a flaw in the API must not own the container.
USER node
CMD ["npm", "start"]
