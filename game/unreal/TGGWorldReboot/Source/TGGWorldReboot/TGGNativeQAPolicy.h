#pragma once
#include "CoreMinimal.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Guid.h"
#include "Misc/Paths.h"
#include "Misc/FileHelper.h"
#include "HAL/FileManager.h"

namespace TGGNativeQA
{
    inline bool IsRequested(const TCHAR* CommandLine)
    {
        return CommandLine && FParse::Param(CommandLine, TEXT("TGGNativeQA"));
    }

    inline bool IsEnabled()
    {
#if UE_BUILD_SHIPPING
        return false;
#else
        return IsRequested(FCommandLine::Get());
#endif
    }

    inline const FString& RunId()
    {
        static const FString Id = FGuid::NewGuid().ToString(EGuidFormats::Digits);
        return Id;
    }

    inline FString ReceiptPath(const TCHAR* Filename)
    {
        const FString Dir = FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("TGGQA"), RunId());
        IFileManager::Get().MakeDirectory(*Dir, true);
        return FPaths::Combine(Dir, Filename);
    }

    inline FString VerificationSlot()
    {
        return FString(TEXT("TGGWorldRebootVerify_")) + RunId();
    }

    inline bool WriteReceipt(const FString& Content, const TCHAR* Filename)
    {
        if (!IsEnabled()) return false;
        const FString Path = ReceiptPath(Filename);
        return FFileHelper::SaveStringToFile(Content, *Path, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }
}
