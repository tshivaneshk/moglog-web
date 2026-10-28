Add-Type -AssemblyName System.Drawing

$srcPath = "C:\Users\tshiv\AndroidStudioProjects\Moglog\Logo2.png"
$pubDir = "C:\Users\tshiv\AndroidStudioProjects\Moglog-Web\public"

function Resize-Png($targetPath, $size) {
    $srcImg = [System.Drawing.Image]::FromFile($srcPath)
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($srcImg, 0, 0, $size, $size)
    $g.Dispose()
    $srcImg.Dispose()
    $bmp.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

Resize-Png (Join-Path $pubDir "Logo2.png") 512
Resize-Png (Join-Path $pubDir "favicon-32x32.png") 32
Resize-Png (Join-Path $pubDir "favicon.png") 64
Resize-Png (Join-Path $pubDir "apple-touch-icon.png") 180
Resize-Png (Join-Path $pubDir "icon-192.png") 192
Resize-Png (Join-Path $pubDir "icon-512.png") 512
Resize-Png (Join-Path $pubDir "logo.png") 512

# Create multi-size favicon.ico
$icoPath = Join-Path $pubDir "favicon.ico"
$bmp32 = New-Object System.Drawing.Bitmap(32, 32)
$srcImg = [System.Drawing.Image]::FromFile($srcPath)
$g = [System.Drawing.Graphics]::FromImage($bmp32)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($srcImg, 0, 0, 32, 32)
$g.Dispose()
$srcImg.Dispose()
$hIcon = $bmp32.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$stream = [System.IO.File]::OpenWrite($icoPath)
$icon.Save($stream)
$stream.Close()
$bmp32.Dispose()

# Create favicon.svg that embeds Logo2
$bytes = [System.IO.File]::ReadAllBytes((Join-Path $pubDir "icon-512.png"))
$b64 = [System.Convert]::ToBase64String($bytes)
$svgContent = "<svg xmlns=""http://www.w3.org/2000/svg"" viewBox=""0 0 512 512"" width=""512"" height=""512""><image href=""data:image/png;base64,$b64"" width=""512"" height=""512""/></svg>"
[System.IO.File]::WriteAllText((Join-Path $pubDir "favicon.svg"), $svgContent)

Write-Host "All favicons (PNG, ICO, SVG) generated successfully from Logo2.png"
