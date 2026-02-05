const path = require('path');
const fs = require('fs');

const configPath = path.join(__dirname, '..', 'config', 'environments.json');
const examplePath = path.join(__dirname, '..', 'config', 'environments.json.example');

function loadConfig() {
  const jsonPath = fs.existsSync(configPath) ? configPath : examplePath;
  const raw = fs.readFileSync(jsonPath, 'utf8');
  return JSON.parse(raw);
}

module.exports = { loadConfig };
