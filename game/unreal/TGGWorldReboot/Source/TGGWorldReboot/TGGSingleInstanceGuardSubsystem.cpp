#include "TGGSingleInstanceGuardSubsystem.h"
#include "HAL/PlatformMisc.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <Windows.h>
#include "Windows/HideWindowsPlatformTypes.h"
#endif

namespace
{
    // Applies only to packaged games; never prevents Unreal Editor PIE sessions.
    static const TCHAR* GuardReceiptPath =
        TEXT("C:/Users/mjaco/.tgg_master_final/betalab/candidates/R11_UNREAL_SOURCE_REPAIR/Config/TGG_SINGLE_INSTANCE_GUARD_RECEIPT.ini");

    void WriteGuardReceipt(const TCHAR* State, bool bExistingOwner, bool bExitRequested, uint32 Win32Error)
    {
        const FString Receipt = FString::Printf(
            TEXT("[TGGSingleInstanceGuard]\n")
            TEXT("Schema=TGG_SINGLE_INSTANCE_GUARD_V4\n")
            TEXT("ObservedAtUtc=%s\n")
            TEXT("Mode=PACKAGED_GAME_ONLY\n")
            TEXT("State=%s\n")
            TEXT("ExistingOwnerObserved=%s\n")
            TEXT("NewDuplicateExitRequested=%s\n")
            TEXT("ExistingProcessesTerminated=0\n")
            TEXT("AutoCleanupEnabled=false\n")
            TEXT("NativeRelaySurvivalGateBypass=false\n")
            TEXT("Win32Error=%u\n")
            TEXT("GameComplete=false\n"),
            *FDateTime::UtcNow().ToIso8601(),
            State,
            bExistingOwner ? TEXT("true") : TEXT("false"),
            bExitRequested ? TEXT("true") : TEXT("false"),
            Win32Error);

        FFileHelper::SaveStringToFile(
            Receipt,
            GuardReceiptPath,
            FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
    }
}

void UTGGSingleInstanceGuardSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);

#if PLATFORM_WINDOWS && !WITH_EDITOR
    HANDLE Mutex = ::CreateMutexW(
        nullptr,
        false,
        L"Local\\TGGWorldReboot_GameInstance_v1");

    if (!Mutex)
    {
        const uint32 Win32Error = static_cast<uint32>(::GetLastError());
        UE_LOG(LogTemp, Error,
            TEXT("TGG_SINGLE_INSTANCE: mutex unavailable (Win32 error %u); exiting only the new instance"),
            Win32Error);
        WriteGuardReceipt(TEXT("MUTEX_UNAVAILABLE"), false, true, Win32Error);
        FPlatformMisc::RequestExit(false);
        return;
    }

    const DWORD Win32Error = ::GetLastError();
    if (Win32Error == ERROR_ALREADY_EXISTS)
    {
        ::CloseHandle(Mutex);
        UE_LOG(LogTemp, Warning,
            TEXT("TGG_SINGLE_INSTANCE: existing packaged game owns mutex; exiting only this newly launched duplicate"));
        WriteGuardReceipt(TEXT("NEW_DUPLICATE_REJECTED"), true, true, static_cast<uint32>(Win32Error));
        FPlatformMisc::RequestExit(false);
        return;
    }

    InstanceMutex = Mutex;
    UE_LOG(LogTemp, Display, TEXT("TGG_SINGLE_INSTANCE: this packaged game acquired the mutex"));
    WriteGuardReceipt(TEXT("PRIMARY_OWNER"), false, false, static_cast<uint32>(Win32Error));
#endif
}

void UTGGSingleInstanceGuardSubsystem::Deinitialize()
{
#if PLATFORM_WINDOWS && !WITH_EDITOR
    if (InstanceMutex)
    {
        ::CloseHandle(static_cast<HANDLE>(InstanceMutex));
        InstanceMutex = nullptr;
    }
#endif
    Super::Deinitialize();
}
