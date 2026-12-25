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

    // Dedicated disposable Family House walk QA. Never enabled in a shipping build.
    inline bool IsHouseWalkRequested(const TCHAR* CommandLine)
    {
        return IsRequested(CommandLine) && FParse::Param(CommandLine, TEXT("TGGHouseWalkQA"));
    }
    inline bool IsHouseWalkEnabled()
    {
        return IsEnabled() && IsHouseWalkRequested(FCommandLine::Get());
    }
    inline bool IsHouseWalkMap(const FString& Package)
    {
        TArray<FString> Parts;
        Package.ParseIntoArray(Parts, TEXT("/"), true);
        if (Parts.Num() != 6 || !Package.StartsWith(TEXT("/Game/TGGWorld/IsolatedImport/"), ESearchCase::CaseSensitive)
            || Parts[5] != TEXT("FamilyHouse_CollisionReview")) return false;
        auto IsRun = [](const FString& Part, const TCHAR* Prefix)
        {
            const int32 Count = FCString::Strlen(Prefix);
            if (!Part.StartsWith(Prefix, ESearchCase::CaseSensitive) || Part.Len() != Count + 32) return false;
            for (int32 I = Count; I < Part.Len(); ++I)
            {
                const TCHAR C = Part[I];
                if (!((C >= TEXT('0') && C <= TEXT('9')) || (C >= TEXT('a') && C <= TEXT('f')))) return false;
            }
            return true;
        };
        return IsRun(Parts[3], TEXT("QA_")) && IsRun(Parts[4], TEXT("CollisionReview_"));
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
