param(
 [Parameter(Mandatory=$true)][string]$ManifestPath,
 [Parameter(Mandatory=$true)][string]$NewOutputDirectory
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$manifest=Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
if($manifest.schema -ne 'tgg.tv.original-dialogue.review.v1' -or $manifest.external_media -ne $false){throw 'Expected original fictional TV dialogue manifest'}
$clips=@($manifest.clips)
if($clips.Count -lt 1 -or $clips.Count -gt 12){throw 'Expected 1-12 original lines'}
$ids=[Collections.Generic.HashSet[string]]::new()
foreach($line in $clips){
 if($line.id -notmatch '^[a-z0-9-]{1,64}$' -or !$ids.Add($line.id) -or $line.voice -notin @('Microsoft David Desktop','Microsoft Zira Desktop') -or [string]::IsNullOrWhiteSpace($line.caption) -or $line.caption.Length -gt 500){throw 'Invalid bounded dialogue entry'}
}
$root=[IO.Path]::GetFullPath($NewOutputDirectory)
if(Test-Path -LiteralPath $root){throw 'Choose a new isolated output directory; existing files never overwritten'}
New-Item -ItemType Directory -Path $root | Out-Null
$res=@()
foreach($line in $clips){
 $s=[System.Speech.Synthesis.SpeechSynthesizer]::new()
 try {
  $s.SelectVoice($line.voice);$s.Rate=0;$s.Volume=85
  $p=Join-Path $root ($line.id+'.wav')
  $fmt=[System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(22050,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
  $s.SetOutputToWaveFile($p,$fmt);$s.Speak($line.caption);$s.SetOutputToNull()
 }finally{$s.Dispose()}
 $b=[IO.File]::ReadAllBytes($p)
 if([Text.Encoding]::ASCII.GetString($b,0,4) -ne 'RIFF' -or [Text.Encoding]::ASCII.GetString($b,8,4) -ne 'WAVE'){throw 'Invalid WAV header'}
 $offset=12;$data=0
 while($offset+8 -lt $b.Length){$tag=[Text.Encoding]::ASCII.GetString($b,$offset,4);$n=[BitConverter]::ToUInt32($b,$offset+4);if($tag -eq 'data'){$data=$n;break};$offset+=8+$n+($n%2)}
 if($data -lt 4410 -or $offset+8+$data -gt $b.Length){throw 'Invalid PCM data'}
 $peak=0;for($i=$offset+8;$i -lt $offset+8+$data;$i+=2){$peak=[Math]::Max($peak,[Math]::Abs([int][BitConverter]::ToInt16($b,$i)))}
 if($peak -eq 0){throw 'Silent voice'}
 $res+=[pscustomobject]@{id=$line.id;duration_seconds=[Math]::Round($data/44100,3);peak_pcm=$peak;sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash;bytes=$b.Length}
}
$receipt=[ordered]@{schema='tgg.tv.dialogue-render.receipt.v1';source='local installed Windows voices; original fictional dialogue';external_media=$false;native_playback_verified=$false;lip_sync_verified=$false;clips=$res}
$receipt | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $root 'dialogue-render-receipt.json') -Encoding utf8
$res | Format-Table
