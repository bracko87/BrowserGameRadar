# Run from the repository root in an authenticated Windows Wrangler session.
# First deploy the separate backend; existing apex/www routes are not changed.
$ErrorActionPreference = 'Stop'
& npx.cmd wrangler deploy --env netlify_backend
if ($LASTEXITCODE -ne 0) { throw 'Backend deployment failed.' }
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$key = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
if ($key.Length -ne 64) { throw 'Unexpected gateway key length.' }
# Pipe the generated secret directly. No interactive clipboard paste into Wrangler.
$key | & npx.cmd wrangler secret put BGR_GATEWAY_KEY --env netlify_backend
if ($LASTEXITCODE -ne 0) { throw 'Secret configuration failed.' }
Set-Clipboard -Value $key
Write-Host 'Backend gateway key configured and copied to clipboard. Paste it into the Netlify environment variable BGR_GATEWAY_KEY, then clear your clipboard.'
