Add-Type -AssemblyName System.Drawing

$src = "C:\Users\roger\.gemini\antigravity\brain\f90d4d08-0e72-4b92-b253-ad5fe1bfa469\app_icon_1791274217407.jpg"
$dir = Split-Path -Parent $PSScriptRoot
$buildDir = Join-Path $dir "build"

if (-not (Test-Path $buildDir)) {
    New-Item -ItemType Directory -Path $buildDir -Force | Out-Null
}

$img = [System.Drawing.Image]::FromFile($src)
$bmp = New-Object System.Drawing.Bitmap 512, 512
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img, 0, 0, 512, 512)

$pngPath = Join-Path $buildDir "icon.png"
$bmp.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)

$g.Dispose()
$bmp.Dispose()
$img.Dispose()

Write-Output "PNG icon successfully saved at: $pngPath"

# Ler bytes para criar ICO 256x256
$bmp256 = New-Object System.Drawing.Bitmap 256, 256
$img2 = [System.Drawing.Image]::FromFile($pngPath)
$g2 = [System.Drawing.Graphics]::FromImage($bmp256)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g2.DrawImage($img2, 0, 0, 256, 256)

$ms = New-Object System.IO.MemoryStream
$bmp256.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$pngBytes = $ms.ToArray()

$g2.Dispose()
$bmp256.Dispose()
$img2.Dispose()
$ms.Dispose()

$icoBytes = New-Object byte[] (22 + $pngBytes.Length)
$icoBytes[0] = 0; $icoBytes[1] = 0
$icoBytes[2] = 1; $icoBytes[3] = 0
$icoBytes[4] = 1; $icoBytes[5] = 0
$icoBytes[6] = 0 # 256
$icoBytes[7] = 0 # 256
$icoBytes[8] = 0
$icoBytes[9] = 0
$icoBytes[10] = 1; $icoBytes[11] = 0
$icoBytes[12] = 32; $icoBytes[13] = 0
$len = $pngBytes.Length
$icoBytes[14] = ($len -band 0xFF)
$icoBytes[15] = (($len -shr 8) -band 0xFF)
$icoBytes[16] = (($len -shr 16) -band 0xFF)
$icoBytes[17] = (($len -shr 24) -band 0xFF)
$icoBytes[18] = 22
$icoBytes[19] = 0
$icoBytes[20] = 0
$icoBytes[21] = 0
[System.Array]::Copy($pngBytes, 0, $icoBytes, 22, $pngBytes.Length)

$icoPath = Join-Path $buildDir "icon.ico"
[System.IO.File]::WriteAllBytes($icoPath, $icoBytes)
Write-Output "ICO icon successfully saved at: $icoPath"
