$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$cepaManager = New-Object -ComObject WIA.DeviceManager
$cepaDevices = @($cepaManager.DeviceInfos | Where-Object { $_.Type -eq 1 })
if ($env:CEPA_SCAN_ACTION -eq 'list') {
 $cepaList = @($cepaDevices | ForEach-Object { @{ id = $_.DeviceID; name = $_.Properties.Item('Name').Value } })
 ConvertTo-Json -InputObject $cepaList -Compress
 exit 0
}
$cepaInfo = $cepaDevices | Where-Object { $_.DeviceID -eq $env:CEPA_DEVICE_ID } | Select-Object -First 1
if ($null -eq $cepaInfo) { throw 'Scanner unavailable' }
$cepaDevice = $cepaInfo.Connect()
$cepaItem = $cepaDevice.Items.Item(1)
foreach ($cepaDpi in @(6147,6148)) { try { $cepaItem.Properties.Item($cepaDpi).Value = 200 } catch {} }
$cepaImage = $cepaItem.Transfer('{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}')
if ($cepaImage.FormatID -ne '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}') {
 $cepaConvert = New-Object -ComObject WIA.ImageProcess
 $cepaConvert.Filters.Add($cepaConvert.FilterInfos.Item('Convert').FilterID)
 $cepaConvert.Filters.Item(1).Properties.Item('FormatID').Value = '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
 $cepaConvert.Filters.Item(1).Properties.Item('Quality').Value = 90
 $cepaImage = $cepaConvert.Apply($cepaImage)
}
$cepaBytes = [byte[]]$cepaImage.FileData.BinaryData
if ($cepaBytes.Length -gt 20000000) { throw 'Scan exceeds 20 MB' }
@{ mime = 'image/jpeg'; data = [Convert]::ToBase64String($cepaBytes) } | ConvertTo-Json -Compress
