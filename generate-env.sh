#!/bin/sh
cd /app/

# Read properties from config map file
configMapContent=$(cat /opt/config/application.properties | tr -d '\r')

# Iterate each line and then export it as environment variable with prefix ENV_ in CONSTANT_CASE format
while IFS= read -r line; do
  if [ -z "$line" ] || [ "$(echo "$line" | cut -c1)" = "#" ]; then
    continue
  fi
key=$(echo "$line" | cut -d'=' -f1)
  formatted_key=$(echo "$key" | sed 's/\([a-z]\)\([A-Z]\)/\1_\2/g' | tr 'a-z' 'A-Z')
  value=$(echo "$line" | cut -d'=' -f2-)
export "ENV_${formatted_key}=$(printf "%s" "$value" | tr -d '\n')"
done <<EOF
$configMapContent
EOF

echo "Environment variables available related to configMap:"
env | grep ENV_

# Use envsubst to get template file with tokens and replace values in the env.js file with the environment variables
envsubst < ./assets/env/env.template.js > ./assets/env/env.js
