# NexaShot text grab helper (Windows): reads text from a PNG with the OCR engine
# built into Windows 10/11 (Windows.Media.Ocr), on the device, and prints JSON.
#   powershell -NoProfile -ExecutionPolicy Bypass -File win-ocr.ps1 -Path <image.png>
param([Parameter(Mandatory = $true)][string]$Path)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Emit($obj) { $obj | ConvertTo-Json -Depth 5 -Compress | Write-Output }

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType = WindowsRuntime]
  $null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

  # WinRT async calls → .NET tasks we can wait on.
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  function Await($op, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
    $null = $task.Wait(-1)
    $task.Result
  }

  $full = [System.IO.Path]::GetFullPath($Path)
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($full)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }
  if ($null -eq $engine) { Emit @{ ok = $false; text = ''; lines = @(); error = 'No OCR language is installed. Add a language with OCR in Settings > Time & language > Language & region.' }; exit 1 }

  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $w = [double]$bitmap.PixelWidth; $h = [double]$bitmap.PixelHeight
  $lines = @()
  foreach ($line in $result.Lines) {
    $minX = [double]::MaxValue; $minY = [double]::MaxValue; $maxX = 0.0; $maxY = 0.0
    foreach ($word in $line.Words) {
      $r = $word.BoundingRect
      $minX = [Math]::Min($minX, $r.X); $minY = [Math]::Min($minY, $r.Y)
      $maxX = [Math]::Max($maxX, $r.X + $r.Width); $maxY = [Math]::Max($maxY, $r.Y + $r.Height)
    }
    $lines += @{ text = $line.Text; x = $minX / $w; y = $minY / $h; w = ($maxX - $minX) / $w; h = ($maxY - $minY) / $h }
  }
  $text = ($result.Lines | ForEach-Object { $_.Text }) -join "`n"
  $stream.Dispose()
  Emit @{ ok = $true; text = $text; lines = $lines }
} catch {
  Emit @{ ok = $false; text = ''; lines = @(); error = $_.Exception.Message }
  exit 1
}
