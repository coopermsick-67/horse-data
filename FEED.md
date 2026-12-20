# Optional JSON race feed

Only use an endpoint you control or have permission to access. The built-in public coverage works without configuration. To replace it locally, put a UTF-8 file named `settings.json` in `%LOCALAPPDATA%\MACEquine\data`, then restart the Windows task. Use an HTTPS address. An optional bearer token is read from the local file. Protect it with your Windows account permissions. The program rejects redirects. Remove the file and restart to restore public coverage.

```json
{"url":"https://example.org/my-authorized-board.json"}
```

The endpoint must return one complete daily board per request in the following format. This example is fictional. The software does not translate arbitrary vendor schemas. Include all relevant dates for yesterday, today and tomorrow using the Eastern meeting day. Supply a stable track identifier and program numbers as strings. Post and observed times require UTC or explicit offsets.

```json
{
  "races": [{
    "trackId":"example-us","track":"Example Park","number":3,"date":"2026-12-20",
    "post":"2026-12-20T16:00:00-05:00","status":"open","surface":"dirt",
    "discipline":"flat_thoroughbred","kind":"morning_line",
    "complete":true,"scratchesChecked":true,"showPool":true,
    "runners":[
      {"program":"1","name":"Example A","odds":"5/2"},
      {"program":"2","name":"Example B","odds":"2/1"},
      {"program":"3","name":"Example C","odds":"7/1"},
      {"program":"4","name":"Example D","odds":"3/1"}
    ]
  }]
}
```

For live prices set `kind` to `live` and include the actual `observed` timestamp. Snapshots older than two minutes are held. Use `scratched:true` on withdrawn runners. Remove an entrant only once its status is resolved. Allowed states are open, pending, cancelled, review and final. Set unknown show-pool availability by omitting the field. Other supported discipline labels include harness, quarter_horse, jumps and other. Unsupported WPS disciplines only get the baseline order when prices permit.

Return the same race identity for a completed race with `status` set to `final`, plus the following fields. Provide actual off time if known. Include scratch program numbers, field size and names when available. For special finishes set `disputed` to true. Keep returning completed races within the reconciliation window.

```json
{"finish":["2","1","4"],"finishNames":["Example B","Example A","Example D"],"starters":4,"scratches":[],"off":"2026-12-20T16:03:00-05:00"}
```

The default cloud workflow always uses its public source. This adapter has no access to your TwinSpires account.

### Optional final dividends

Supply the following prices object on final records to enable the paper ledger. Amounts and bases are integer cents. WPS arrays follow finish order, starting with first place. A trifecta requires an explicit matching order. For a confirmed closed pool use {"off":true} instead of the corresponding price. A confirmed refund uses {"refund":true}. Missing data is pending.

```json
{"prices":{"win":{"base":200,"paid":[800]},"place":{"base":200,"paid":[400,340]},"show":{"base":200,"paid":[300,280,220]},"tri":{"base":50,"order":["2","1","4"],"paid":[12345]}}}
```
