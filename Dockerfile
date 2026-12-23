FROM us-docker.pkg.dev/iaas-gcr-reg-prd-ad3d/golden/nginx:alpine

MAINTAINER I Reports IT <rodrigo.viviano@equifax.com>

#Arguments for Build Metadata
ARG GIT_COMMIT
ARG GIT_URL
ARG GIT_BRANCH
ARG BUILD_NUMBER
ARG BUILD_URL

LABEL maintainer="rodrigo.viviano@equifax.com" \
      GIT_COMMIT="${GIT_COMMIT}" \
      GIT_URL="${GIT_URL}" \
      GIT_BRANCH="${GIT_BRANCH}" \
      BUILD_NUMBER="${BUILD_NUMBER}" \
      BUILD_URL="${BUILD_URL}"

# Copy nginx conf files repo directory
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

WORKDIR "/app"

# Copy application to nginx html directory
COPY ./dist/ui-batch-latam-frontend/browser /app
COPY ./dist/ui-batch-latam-frontend/3rdpartylicenses.txt /app

USER root

RUN mkdir /var/cache/nginx/client_temp && \
    mkdir /var/cache/nginx/proxy_temp && \
    mkdir /var/cache/nginx/fastcgi_temp && \
    mkdir /var/cache/nginx/uwsgi_temp && \
    mkdir /var/cache/nginx/scgi_temp

RUN chown -R nginx:nginx /var/cache/nginx

# Copy script to make configMap work with nginx
COPY generate-env.sh /app/generate-env.sh
RUN chown efx_container_user /app/generate-env.sh && chmod u+x /app/generate-env.sh

# Change the permissions of the env folder to allow overwriting files inside it
RUN chown -R efx_container_user /app/assets/env

USER nginx
