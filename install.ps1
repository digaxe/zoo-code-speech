$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

npm install
if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed' }

npm run compile
if ($LASTEXITCODE -ne 0) { throw 'Compile failed' }

npx --yes @vscode/vsce package --allow-missing-repository --skip-license -o zoo-code-speech.vsix
if ($LASTEXITCODE -ne 0) { throw 'Package failed' }

$ErrorActionPreference = 'Continue'
code --install-extension zoo-code-speech.vsix --force 2>&1 | Where-Object { $_ -notmatch 'DEP0169|trace-deprecation|NativeCommandError' }
Write-Host 'Done. In VS Code, run: Developer: Reload Window'
