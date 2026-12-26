param([Parameter(Mandatory=$true)][ValidatePattern('^[a-z0-9]{20}$')][string]$ProjectRef)
$ErrorActionPreference = 'Stop'
try {
  # Capture server keys in memory. Never print, persist or pass them as CLI arguments.
  $keys = @(npx --yes supabase@3.2.0 projects api-keys --remote=$ProjectRef --output json --reveal 2>$null | ConvertFrom-Json)
  if ($LASTEXITCODE -ne 0) { throw 'Unable to read project key inventory.' }
  foreach ($item in $keys) {
    if ($item.type -eq 'legacy' -and $item.name -eq 'anon') { $gatewayJwt = [string]$item.api_key }
    if ($item.type -eq 'secret' -and $item.name -eq 'default') { $serviceKey = [string]$item.api_key }
    if ($item.type -eq 'legacy' -and $item.name -eq 'service_role') { $legacyServiceKey = [string]$item.api_key }
  }
  if (-not $serviceKey) { $serviceKey = $legacyServiceKey }
  if (-not $gatewayJwt -or -not $serviceKey) { throw 'Required project keys are unavailable.' }
  $headers = @{ Authorization = 'Bearer ' + $gatewayJwt; apikey = $serviceKey; 'x-blood-configure-gateway' = '1' }
  # Legacy runtimes authenticate their service key on Authorization.
  if ($serviceKey.StartsWith('eyJ')) { $headers.Authorization = 'Bearer ' + $serviceKey }
  $result = Invoke-WebRequest -Method Post -Uri "https://$ProjectRef.supabase.co/functions/v1/send-blood-email" `
    -Headers $headers -ContentType 'application/json' -Body (@{ gatewayJwt = $gatewayJwt } | ConvertTo-Json) -UseBasicParsing
  if ($result.StatusCode -ne 200 -or $result.Content -ne 'Gateway configured') { throw 'Gateway configuration was not confirmed.' }
  Write-Output 'Gateway configured successfully. JWT gateway verification remains enabled.'
} catch {
  # HTTP exception details can include request data. Return a fixed message only.
  throw 'Gateway setup failed. Check deployment, CLI account access and runtime key configuration.'
} finally {
  $keys=$null; $serviceKey=$null; $legacyServiceKey=$null; $gatewayJwt=$null; $headers=$null
}
