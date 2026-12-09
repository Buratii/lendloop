const config = {
  '*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}': [
    'eslint --fix --max-warnings=0 --no-warn-ignored',
    'prettier --write',
  ],
  '*.{json,jsonc,md,mdx,yml,yaml,css,scss}': 'prettier --write --ignore-unknown',
};

export default config;
