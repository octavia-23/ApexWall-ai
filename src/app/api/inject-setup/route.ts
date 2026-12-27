import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import {
  resolveACSetupsRoot,
  matchACCarFolder,
  getWindowsDocsCandidates,
} from "@/lib/sim-path-resolver";
import {
  resolveContainedPath,
  sanitizePathSegment,
  sanitizeSetupFilename,
} from "@/lib/security-utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sim, car, track, filename, content, customCarFolder } = body;

    if (!filename || typeof content !== "string" || !content) {
      return NextResponse.json(
        { success: false, error: "Missing filename or content payload." },
        { status: 400 }
      );
    }

    let safeFilename: string;
    let safeCar: string;
    let safeTrack: string;
    let safeCustomCar: string;
    try {
      safeFilename = sanitizeSetupFilename(filename);
      safeCar = sanitizePathSegment(car, "generic");
      safeTrack = sanitizePathSegment(track, "spa");
      safeCustomCar = customCarFolder ? sanitizePathSegment(customCarFolder, "") : "";
    } catch (pathErr: any) {
      return NextResponse.json(
        { success: false, error: pathErr?.message || "Invalid path or filename." },
        { status: 400 }
      );
    }

    if (sim === "assetto-corsa") {
      const rootInfo = resolveACSetupsRoot();
      if (!rootInfo.setupsRoot) {
        return NextResponse.json(
          {
            success: false,
            error: "Could not locate Assetto Corsa setups folder on this PC.",
            searched: rootInfo.searchedCandidates,
          },
          { status: 404 }
        );
      }

      // Determine car folder: custom override or intelligent token match
      let targetCarFolder = safeCustomCar;
      if (!targetCarFolder) {
        const match = matchACCarFolder(rootInfo.setupsRoot, car || "");
        targetCarFolder = sanitizePathSegment(match.folder || "generic", "generic");
      }

      const trackFolder = track ? safeTrack : "generic";
      const targetDir = resolveContainedPath(rootInfo.setupsRoot, targetCarFolder, trackFolder);
      const genericDir = resolveContainedPath(rootInfo.setupsRoot, targetCarFolder, "generic");

      // 1. Write to track specific setup directory
      fs.mkdirSync(targetDir, { recursive: true });
      const targetFilePath = resolveContainedPath(targetDir, safeFilename);
      fs.writeFileSync(targetFilePath, content, "utf8");

      // 2. Write to generic setup directory so it is visible on all tracks in AC
      let genericFilePath: string | null = null;
      let genericWarning: string | undefined;
      try {
        fs.mkdirSync(genericDir, { recursive: true });
        genericFilePath = resolveContainedPath(genericDir, safeFilename);
        fs.writeFileSync(genericFilePath, content, "utf8");
      } catch (genErr: any) {
        genericWarning = genErr?.message || "Could not write copy to generic setup folder.";
        console.warn("[API INJECT] Generic folder write warning:", genericWarning);
      }

      return NextResponse.json({
        success: true,
        message: `Successfully injected setup into Assetto Corsa!`,
        carFolder: targetCarFolder,
        trackFolder,
        setupsRoot: rootInfo.setupsRoot,
        savedPath: targetFilePath,
        genericPath: genericFilePath,
        ...(genericWarning ? { warnings: [genericWarning] } : {}),
      });
    }

    // For other sims (ACC, iRacing, F1, etc.)
    const docs = getWindowsDocsCandidates();
    const primaryDocs = docs[0] || path.join(process.env.USERPROFILE || "C:\\", "Documents");
    let targetDir = "";

    if (sim === "acc") {
      targetDir = resolveContainedPath(primaryDocs, "Assetto Corsa Competizione", "Setups", safeCar, safeTrack);
    } else if (sim === "assetto-corsa-evo" || sim === "acevo") {
      targetDir = resolveContainedPath(primaryDocs, "Assetto Corsa Evo", "setups", safeCar, safeTrack);
    } else if (sim === "iracing") {
      targetDir = resolveContainedPath(primaryDocs, "iRacing", "setups", safeCar, safeTrack);
    } else if (sim === "f1") {
      targetDir = resolveContainedPath(primaryDocs, "My Games", "F1 24", "setups", safeTrack);
    } else {
      targetDir = resolveContainedPath(primaryDocs, "ApexWall_Setups", safeCar, safeTrack);
    }

    fs.mkdirSync(targetDir, { recursive: true });
    const filePath = resolveContainedPath(targetDir, safeFilename);
    fs.writeFileSync(filePath, content, "utf8");

    return NextResponse.json({
      success: true,
      message: `Setup injected successfully!`,
      savedPath: filePath,
    });
  } catch (error: any) {
    console.error("[API INJECT ERROR]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to inject setup." },
      { status: 500 }
    );
  }
}
