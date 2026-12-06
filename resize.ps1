# Réduit les images d'actualités en vignettes JPEG 400x225 (recadrage centré 16:9).
# Utilise le décodeur d'images de Windows (WIC) : JPEG, PNG, GIF, WebP.
# Usage : powershell -NoProfile -File resize.ps1 <dossier>   (lit in_*.img, écrit out_*.jpg)
param([string]$dir)
Add-Type -AssemblyName PresentationCore
$W = 400; $H = 225
Get-ChildItem -LiteralPath $dir -Filter 'in_*.img' | ForEach-Object {
  $s = $null; $o = $null
  try {
    $s = [IO.File]::OpenRead($_.FullName)
    $src = [Windows.Media.Imaging.BitmapDecoder]::Create($s, 'IgnoreColorProfile', 'OnLoad').Frames[0]
    $r = [Math]::Max($W / $src.PixelWidth, $H / $src.PixelHeight)
    $scaled = New-Object Windows.Media.Imaging.TransformedBitmap $src, (New-Object Windows.Media.ScaleTransform $r, $r)
    $x = [int][Math]::Max(0, ($scaled.PixelWidth - $W) / 2); $y = [int][Math]::Max(0, ($scaled.PixelHeight - $H) / 2)
    $cw = [Math]::Min($W, $scaled.PixelWidth - $x); $ch = [Math]::Min($H, $scaled.PixelHeight - $y)
    $crop = New-Object Windows.Media.Imaging.CroppedBitmap $scaled, (New-Object Windows.Int32Rect $x, $y, $cw, $ch)
    $enc = New-Object Windows.Media.Imaging.JpegBitmapEncoder
    $enc.QualityLevel = 72
    $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($crop))
    $o = [IO.File]::Create((Join-Path $dir (($_.BaseName -replace '^in_', 'out_') + '.jpg')))
    $enc.Save($o)
  } catch {
    # secours : ancien décodeur GDI+ (certains JPEG que WIC refuse)
    if ($o) { $o.Dispose(); $o = $null }; if ($s) { $s.Dispose(); $s = $null }
    try {
      Add-Type -AssemblyName System.Drawing
      $img = [System.Drawing.Image]::FromFile($_.FullName)
      $r = [Math]::Max($W / $img.Width, $H / $img.Height)
      $cw = [int]($W / $r); $ch = [int]($H / $r); $cx = [int](($img.Width - $cw) / 2); $cy = [int](($img.Height - $ch) / 2)
      $bmp = New-Object System.Drawing.Bitmap $W, $H
      $g = [System.Drawing.Graphics]::FromImage($bmp); $g.InterpolationMode = 'HighQualityBicubic'
      $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $W, $H), (New-Object System.Drawing.Rectangle $cx, $cy, $cw, $ch), 'Pixel')
      $bmp.Save((Join-Path $dir (($_.BaseName -replace '^in_', 'out_') + '.jpg')), [System.Drawing.Imaging.ImageFormat]::Jpeg)
      $g.Dispose(); $bmp.Dispose(); $img.Dispose()
    } catch { }
  } finally { if ($o) { $o.Dispose() }; if ($s) { $s.Dispose() } }
}
