# Đăng ký Autopilot tự chạy mỗi khi đăng nhập Windows (chạy 1 lần, không cần quyền admin).
$node = (Get-Command node).Source
$dir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$act  = New-ScheduledTaskAction -Execute $node -Argument "server.mjs" -WorkingDirectory $dir
$trg  = New-ScheduledTaskTrigger -AtLogOn
$set  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName "ITToolHubAutopilot" -Action $act -Trigger $trg -Settings $set -Force | Out-Null
Start-ScheduledTask -TaskName "ITToolHubAutopilot"
Write-Host "Đã cài. Autopilot tự chạy khi đăng nhập. Gỡ: Unregister-ScheduledTask ITToolHubAutopilot"
