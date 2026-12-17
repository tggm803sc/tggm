$ErrorActionPreference='SilentlyContinue'
$root='C:\Users\mjaco\.tgg_master_final'
$ai="$root\ai_runtime"
$reports="$root\reports"
$health="$ai\TGG_RUNTIME_HEALTH.ps1"
$stack="$ai\START_TGG_AI_STACK.cmd"
$py='C:\Users\mjaco\AppData\Local\Programs\Python\Python312\python.exe'
$comfyRoot='C:\Users\mjaco\Downloads\TGG_4060_LOW_VRAM_AUTO_RECOVERY_V2\TGG_4060_LOW_VRAM_V2\runtime\ComfyUI'
$comfyMain="$comfyRoot\main.py"
$comfyOut="$comfyRoot\..\..\logs\comfy_continuity.out.log"
$comfyErr="$comfyRoot\..\..\logs\comfy_continuity.err.log"
$statePath="$reports\TGG_CONTINUITY_STATE.json"
$readinessPath="$reports\TGG_INFINITETALK_READINESS.json"
$log="$reports\TGG_CONTINUITY.log"
$created=$false
$mutex=[System.Threading.Mutex]::new($true,'Global\TGG_CONTINUITY_WATCHDOG_V2',[ref]$created)
if(-not $created){exit 0}

$wavSrc="$comfyRoot\models\audio_encoders\wav2vec2-chinese-base_fp16.safetensors"
$wavDst="$comfyRoot\models\wav2vec2\wav2vec2-chinese-base_fp16.safetensors"
New-Item -ItemType Directory -Force -Path (Split-Path $wavDst -Parent) | Out-Null
if((Test-Path $wavSrc) -and -not (Test-Path $wavDst)){try{New-Item -ItemType HardLink -Path $wavDst -Target $wavSrc | Out-Null}catch{Copy-Item $wavSrc $wavDst -Force}}

$deps=@(
  [ordered]@{id='wav2vec2';name='wav2vec2-chinese-base_fp16.safetensors';path=$wavDst;url='';bytes=[int64]190115368;sha='000813e441020f18cff844c969d2d5d4adc2a5ce46b2db1f23950b05d88805b4'},
  [ordered]@{id='infinitetalk_patch';name='Wan2_1-InfiniteTalk_Single_Q4_K_M.gguf';path="$comfyRoot\models\diffusion_models\WanVideo\InfiniteTalk\Wan2_1-InfiniteTalk_Single_Q4_K_M.gguf";url='https://huggingface.co/Kijai/WanVideo_comfy_GGUF/resolve/main/InfiniteTalk/Wan2_1-InfiniteTalk_Single_Q4_K_M.gguf';bytes=[int64]1403374240;sha='1cf24985c792e1876513aa7916193efaff7e5de92decd0f5ddb4e1c405571e53'},
  [ordered]@{id='wan21_vae';name='Wan2_1_VAE_bf16.safetensors';path="$comfyRoot\models\vae\wanvideo\Wan2_1_VAE_bf16.safetensors";url='https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/Wan2_1_VAE_bf16.safetensors';bytes=[int64]253806278;sha='1ab9a32cc2c740f6e39d80d367ce5dcc28db8c71b79b28670546b8973e9d75f9'},
  [ordered]@{id='melband_vocal';name='MelBandRoformer_fp16.safetensors';path="$comfyRoot\models\diffusion_models\MelBandRoFormer\MelBandRoformer_fp16.safetensors";url='https://huggingface.co/Kijai/MelBandRoFormer_comfy/resolve/main/MelBandRoformer_fp16.safetensors';bytes=[int64]456479072;sha='6119aef379a6c7264e0b37db65ae1e6488b8ca4a00baf56d6d244737b8488226'},
  [ordered]@{id='lightx2v_lora';name='lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors';path="$comfyRoot\models\loras\WanVideo\Lightx2v\lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors";url='https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/Lightx2v/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors';bytes=[int64]738005744;sha='85c4a61c30e0497aa44b91d93a893b624708461a56fe5485183b28fa07e2dfb3'},
  [ordered]@{id='clip_vision';name='clip_vision_h.safetensors';path="$comfyRoot\models\clip_vision\clip_vision_h.safetensors";url='https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/clip_vision/clip_vision_h.safetensors';bytes=[int64]1264219396;sha='64a7ef761bfccbadbaa3da77366aac4185a6c58fa5de5f589b42a65bcc21f161'},

  [ordered]@{id='wan21_base_q3';name='wan2.1-i2v-14b-480p-Q3_K_S.gguf';path="$comfyRoot\models\diffusion_models\WanVideo\wan2.1-i2v-14b-480p-Q3_K_S.gguf";url='https://huggingface.co/city96/Wan2.1-I2V-14B-480P-gguf/resolve/main/wan2.1-i2v-14b-480p-Q3_K_S.gguf';bytes=[int64]7925939584;sha='ed6dc77278b1d95afa36fa5ccead05335779ea18c5ada5eb74e61dfffb56a003'}
)

function ComfyOnline { try{$null=Invoke-RestMethod 'http://127.0.0.1:8188/system_stats' -TimeoutSec 2; return $true}catch{return $false} }
function ComfyProcess { return @(Get-CimInstance Win32_Process | Where-Object {$_.Name -eq 'python.exe' -and $_.CommandLine -match 'ComfyUI\\main.py|ComfyUI/main.py'}).Count -gt 0 }
function DepCurl([string]$name){ return @(Get-CimInstance Win32_Process | Where-Object {$_.Name -eq 'curl.exe' -and $_.CommandLine -like "*$name*"}).Count -gt 0 }
function StartDep($d){
  New-Item -ItemType Directory -Force -Path (Split-Path $d.path -Parent) | Out-Null
  $curl="$env:SystemRoot\System32\curl.exe"
  Start-Process -WindowStyle Hidden -FilePath $curl -ArgumentList @('-L','--fail','--retry','12','--retry-delay','5','-C','-','-o',$d.path,$d.url) | Out-Null
}
function DepState($d){
  $marker="$($d.path).sha256.ok"
  $len=if(Test-Path $d.path){[int64](Get-Item $d.path).Length}else{0}
  if((Test-Path $marker) -and $len -ne $d.bytes){Remove-Item $marker -Force}
  if(Test-Path $marker){return [ordered]@{state='VERIFIED';bytes=$len;target_bytes=$d.bytes;percent=100.0;verified=$true;download_process=$false}}
  $dl=DepCurl $d.name
  if($len -lt $d.bytes){
    return [ordered]@{state=if($dl){'DOWNLOADING'}else{'WAITING_STAGER'};bytes=$len;target_bytes=$d.bytes;percent=[math]::Round(($len/[double]$d.bytes)*100,2);verified=$false;download_process=$dl}
  }
  if($len -gt $d.bytes){
    return [ordered]@{state='SIZE_FAIL_NEEDS_STAGER_RECOVERY';bytes=$len;target_bytes=$d.bytes;percent=100;verified=$false;download_process=$dl}
  }
  if($dl){return [ordered]@{state='FINALIZING';bytes=$len;target_bytes=$d.bytes;percent=100;verified=$false;download_process=$true}}
  return [ordered]@{state='READY_FOR_STAGER_VERIFY';bytes=$len;target_bytes=$d.bytes;percent=100;verified=$false;download_process=$false}
}

while($true){
  $now=(Get-Date).ToString('o')
  try{$h=& powershell -NoProfile -ExecutionPolicy Bypass -File $health | ConvertFrom-Json; if($h.workstation -ne 'READY' -or $h.local_llm -ne 'ONLINE'){Start-Process -WindowStyle Hidden -FilePath 'cmd.exe' -ArgumentList @('/c',$stack) | Out-Null}}catch{}
  $comfy=ComfyOnline
  if(-not $comfy -and -not (ComfyProcess)){Start-Process -WindowStyle Hidden -FilePath $py -WorkingDirectory $comfyRoot -ArgumentList @($comfyMain,'--listen','127.0.0.1','--port','8188','--lowvram','--preview-method','none','--disable-auto-launch') -RedirectStandardOutput $comfyOut -RedirectStandardError $comfyErr | Out-Null; Start-Sleep 8; $comfy=ComfyOnline}

  $states=[ordered]@{}
  $active=$null
  foreach($d in $deps){
    if($active){
      $len=if(Test-Path $d.path){[int64](Get-Item $d.path).Length}else{0}; $marker="$($d.path).sha256.ok"; $states[$d.id]=[ordered]@{state=if(Test-Path $marker){'VERIFIED'}else{'QUEUED'};bytes=$len;target_bytes=$d.bytes;percent=[math]::Round(($len/[double]$d.bytes)*100,2);verified=(Test-Path $marker);download_process=(DepCurl $d.name)}
      continue
    }
    $st=DepState $d; $states[$d.id]=$st
    if(-not $st.verified){$active=$d.id}
  }
  $umtPath="$comfyRoot\models\text_encoders\umt5_xxl_fp8_e4m3fn_scaled.safetensors"
  $umtLen=if(Test-Path $umtPath){[int64](Get-Item $umtPath).Length}else{0}
  $allVerified=$true; foreach($k in $states.Keys){if(-not $states[$k].verified){$allVerified=$false;break}}
  if($umtLen -ne 6735906897){$allVerified=$false; if(-not $active){$active='umt5_scaled_local'}}
  $freeRam=[math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB,2)
  $gpu='UNKNOWN';$vramFree='UNKNOWN'; try{$s=Invoke-RestMethod 'http://127.0.0.1:8188/system_stats' -TimeoutSec 2;$gpu=$s.devices[0].name;$vramFree=[math]::Round($s.devices[0].vram_free/1MB)}catch{}
  $state=[ordered]@{timestamp=$now;continuity='ONLINE';chat_independent=$true;auto_next='ALWAYS_ON';comfy=if($comfy){'ONLINE'}else{'RECOVERING'};gpu=$gpu;vram_free_mb=$vramFree;ram_free_gb=$freeRam;infinitetalk=[ordered]@{status=if($allVerified){'DEPENDENCIES_VERIFIED_READY_FOR_SMOKE'}else{'DEPENDENCY_AUTONEXT'};active_dependency=$active;dependencies=$states}}
  $state|ConvertTo-Json -Depth 10|Set-Content $statePath -Encoding UTF8
    $readiness=[ordered]@{status='TGG_INFINITETALK_READINESS';route='LOW_VRAM_LOCAL_GGUF';cloud_paid_nodes='EXCLUDED';hardware=[ordered]@{gpu=$gpu;ram_free_gb=$freeRam;vram_free_mb=$vramFree;heavy_gate_vram_mb=4500};dependencies=[ordered]@{main_model=$states['wan21_base_q3'];infinitetalk_patch=$states['infinitetalk_patch'];vae=$states['wan21_vae'];wav2vec2=$states['wav2vec2'];clip_vision=$states['clip_vision'];lightx2v_lora=$states['lightx2v_lora'];melband_vocal=$states['melband_vocal'];umt5=[ordered]@{state=if($umtLen -eq 6735906897){'PRESENT_LOCAL'}else{'MISSING'};path=$umtPath;bytes=$umtLen}};current_status=$state.infinitetalk.status;active_dependency=$active;updated=$now}
  $readiness|ConvertTo-Json -Depth 10|Set-Content $readinessPath -Encoding UTF8
  "$now comfy=$($state.comfy) auto_next=$($state.infinitetalk.status) active=$active ram=$freeRam vram=$vramFree"|Add-Content $log
  Start-Sleep 20
}

