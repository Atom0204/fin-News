import { NextResponse } from "next/server";

export function checkDashboardPin(request: Request): NextResponse | null {
  const configuredPin = process.env.DASHBOARD_PIN?.trim();
  if (!configuredPin) return null;

  const providedPin = request.headers.get("x-dashboard-pin")?.trim();
  if (providedPin === configuredPin) return null;

  return NextResponse.json(
    { error: "Passcode required to access dashboard intelligence endpoints." },
    { status: 401 }
  );
}
