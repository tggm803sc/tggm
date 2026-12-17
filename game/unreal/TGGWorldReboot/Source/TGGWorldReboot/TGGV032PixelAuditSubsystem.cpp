#include "TGGV032PixelAuditSubsystem.h"

#include "Engine/World.h"
#include "HAL/FileManager.h"
#include "IImageWrapper.h"
#include "IImageWrapperModule.h"
#include "Misc/Crc.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"
#include "Modules/ModuleManager.h"
#include "TimerManager.h"

namespace
{
    const TCHAR* ImagePath = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_BOOT.png");
    const TCHAR* ReceiptPath = TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_VGFX01_PIXEL_AUDIT.ini");
    constexpr int64 MaxCompressedBytes = 40LL * 1024LL * 1024LL;
    constexpr int64 MaxPixels = 3840LL * 2160LL;
}

void UTGGV032PixelAuditSubsystem::OnWorldBeginPlay(UWorld& World)
{
    Super::OnWorldBeginPlay(World);
    if (!World.IsGameWorld())
    {
        return;
    }
    SessionStartUtc = FDateTime::UtcNow();
    WriteReceipt(TEXT("WAITING"), TEXT("Awaiting a screenshot from this process"),
                 0, 0, 0, 0, 0, 0, 0.0, 0, 0, 0, false);
    World.GetTimerManager().SetTimer(AuditTimer, this,
        &UTGGV032PixelAuditSubsystem::TryAuditPng, 1.0f, true, 4.0f);
}

void UTGGV032PixelAuditSubsystem::Deinitialize()
{
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(AuditTimer);
    }
    Super::Deinitialize();
}

void UTGGV032PixelAuditSubsystem::WriteReceipt(
    const FString& Status, const FString& Reason,
    int32 Width, int32 Height, int64 Sampled, int32 HistogramBins,
    int32 MinLuma, int32 MaxLuma, double MeanLuma,
    int64 CyanPixels, int64 MagentaPixels, uint32 Crc32,
    bool bScreenshotFresh) const
{
    const FString Data = FString::Printf(
        TEXT("[TGGV032PixelAudit]\n")
        TEXT("Schema=TGG_VGFX01_PNG_PIXEL_AUDIT_V1\n")
        TEXT("ObservedAtUTC=%s\n")
        TEXT("SessionStartUTC=%s\n")
        TEXT("Status=%s\n")
        TEXT("Reason=%s\n")
        TEXT("Source=PNG_SCREENSHOT_ON_DISK\n")
        TEXT("Path=TGG_VGFX01_BOOT.png\n")
        TEXT("ScreenshotFreshInThisSession=%s\n")
        TEXT("Width=%d\nHeight=%d\n")
        TEXT("PixelsSampled=%lld\nHistogramBinsUsed=%d\n")
        TEXT("MinLuminance=%d\nMaxLuminance=%d\nMeanLuminance=%.2f\n")
        TEXT("CyanLikeSamples=%lld\nMagentaLikeSamples=%lld\n")
        TEXT("RawPixelCRC32=%08x\n")
        TEXT("ImageArrayDecoded=%s\n")
        TEXT("HumanVisualReviewed=false\n")
        TEXT("VisualQualityCertified=false\n")
        TEXT("MissionProgressCertified=false\n")
        TEXT("ProductionSaveMutated=false\n")
        TEXT("GameComplete=false\n"),
        *FDateTime::UtcNow().ToIso8601(), *SessionStartUtc.ToIso8601(),
        *Status, *Reason,
        bScreenshotFresh ? TEXT("true") : TEXT("false"),
        Width, Height, static_cast<long long>(Sampled),
        HistogramBins, MinLuma, MaxLuma, MeanLuma,
        static_cast<long long>(CyanPixels), static_cast<long long>(MagentaPixels),
        Crc32,
        Status == TEXT("PASS_IMAGE_ARRAY") ? TEXT("true") : TEXT("false"));
    FFileHelper::SaveStringToFile(
        Data, ReceiptPath,
        FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

void UTGGV032PixelAuditSubsystem::TryAuditPng()
{
    if (bComplete)
    {
        return;
    }
    ++AttemptCount;
    const auto Retry = [this](const FString& Reason)
    {
        const bool bExhausted = AttemptCount >= 12;
        WriteReceipt(
            bExhausted ? TEXT("NO_PIXEL_PROOF") : TEXT("WAITING"),
            Reason, 0, 0, 0, 0, 0, 0, 0.0, 0, 0, 0, false);
        if (bExhausted)
        {
            bComplete = true;
            if (UWorld* World = GetWorld())
            {
                World->GetTimerManager().ClearTimer(AuditTimer);
            }
        }
    };
    IFileManager& Files = IFileManager::Get();
    if (!Files.FileExists(ImagePath))
    {
        Retry(TEXT("Screenshot missing"));
        return;
    }
    const FDateTime FileTimeUtc = Files.GetTimeStamp(ImagePath);
    if (FileTimeUtc < SessionStartUtc)
    {
        Retry(TEXT("Screenshot predates this process"));
        return;
    }
    const int64 BytesOnDisk = Files.FileSize(ImagePath);
    if (BytesOnDisk <= 0 || BytesOnDisk > MaxCompressedBytes)
    {
        Retry(TEXT("Screenshot byte-size out of range"));
        return;
    }
    TArray<uint8> Compressed;
    if (!FFileHelper::LoadFileToArray(Compressed, ImagePath))
    {
        Retry(TEXT("Screenshot unreadable"));
        return;
    }

    IImageWrapperModule& ImageModule =
        FModuleManager::LoadModuleChecked<IImageWrapperModule>(TEXT("ImageWrapper"));
    const TSharedPtr<IImageWrapper> Wrapper =
        ImageModule.CreateImageWrapper(EImageFormat::PNG);
    if (!Wrapper.IsValid() ||
        !Wrapper->SetCompressed(Compressed.GetData(), Compressed.Num()))
    {
        Retry(TEXT("PNG header decode failed"));
        return;
    }
    const int64 W = Wrapper->GetWidth();
    const int64 H = Wrapper->GetHeight();
    if (W < 320 || H < 200 || W * H > MaxPixels)
    {
        Retry(TEXT("PNG dimensions out of range"));
        return;
    }
    TArray64<uint8> Bgra;
    if (!Wrapper->GetRaw(ERGBFormat::BGRA, 8, Bgra) ||
        Bgra.Num() < W * H * 4)
    {
        Retry(TEXT("PNG pixel conversion failed"));
        return;
    }

    int32 Histogram[64] = {};
    int32 MinimumLuma = 255;
    int32 MaximumLuma = 0;
    int64 Samples = 0, Sum = 0, Cyan = 0, Magenta = 0;
    const int64 PixelCount = W * H;
    const int64 Stride = FMath::Max<int64>(1, PixelCount / 75000);
    for (int64 I = 0; I < PixelCount; I += Stride)
    {
        const int64 Offset = I * 4;
        const int32 B = Bgra[Offset + 0];
        const int32 G = Bgra[Offset + 1];
        const int32 R = Bgra[Offset + 2];
        const int32 Luma = (54 * R + 183 * G + 19 * B) / 256;
        MinimumLuma = FMath::Min(MinimumLuma, Luma);
        MaximumLuma = FMath::Max(MaximumLuma, Luma);
        Sum += Luma;
        Histogram[(R >> 6) * 16 + (G >> 6) * 4 + (B >> 6)]++;
        if (G > 125 && B > 135 && R < 140) ++Cyan;
        if (R > 150 && B > 140 && G < 125) ++Magenta;
        ++Samples;
    }
    int32 OccupiedBins = 0;
    for (const int32 Bin : Histogram)
    {
        if (Bin > 0) ++OccupiedBins;
    }
    const uint32 Crc = FCrc::MemCrc32(Bgra.GetData(),
        static_cast<int32>(PixelCount * 4));
    const bool bUsable = Samples >= 1000 &&
        OccupiedBins > 5 &&
        MaximumLuma - MinimumLuma >= 35;
    WriteReceipt(
        bUsable ? TEXT("PASS_IMAGE_ARRAY") : TEXT("REVIEW_REQUIRED"),
        bUsable ? TEXT("PNG decoded; nonblank color and contrast checks passed")
                : TEXT("PNG decoded; low visual diversity, manual review needed"),
        static_cast<int32>(W), static_cast<int32>(H), Samples,
        OccupiedBins, MinimumLuma, MaximumLuma,
        Samples > 0 ? double(Sum) / double(Samples) : 0.0,
        Cyan, Magenta, Crc, true);
    bComplete = true;
    if (UWorld* World = GetWorld())
    {
        World->GetTimerManager().ClearTimer(AuditTimer);
    }
}
