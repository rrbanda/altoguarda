# Risk

Status: **As built.** Route: `/risk`. Requirement: AR-F07.

Risk is where the book is summarized against the policy: heat, regime, circuit breakers, and the kill switch.

## What you see

The regime card uses the server label: RISK_ON, MODERATE, CAUTIOUS, or OFF. Circuit breakers show which limits are quiet and which have tripped. The kill switch is the emergency control.

## The kill switch

Activating it closes the PostgreSQL gate and cancels entry orders that are still pending or submitted. Stop-loss and take-profit orders stay. Liquidating every position happens only when that request is explicit.

Deactivating it reopens the gate only when the latest reconciliation is clean and younger than five minutes. Otherwise the control stays closed and the screen receives the reason.

A drawdown that reaches the hard-stop threshold can activate the kill switch from the risk snapshot job. That path is the policy, not a model decision.

## What it will not do

The agent cannot clear the switch. A clean reconciliation cannot clear it either, while the source of the close is the kill switch. Heat limits on this page are the server's. Reflections do not edit them.
