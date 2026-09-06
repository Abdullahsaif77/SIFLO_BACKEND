module.exports = {
  '*.{js,jsx}': ['eslint --fix', 'prettier --write', 'git add'],
  '*.{json,md,yml,yaml}': ['prettier --write', 'git add'],
};
