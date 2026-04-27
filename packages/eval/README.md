# @beacon/eval

Golden-set eval harness for Beacon. Define expected behavior in YAML or JSON; run with the `beacon-eval` CLI or the programmatic `runEval()`.

```yaml
# golden.yaml
name: sample-policies
cases:
  - question: How long do I have to return an item?
    expectAnswerContains: ["30 days"]
    expectCitedSources: ["refunds.md"]
  - question: What is the meaning of life?
    expectRefusal: true
```

```bash
beacon-eval ./my-beacon.js ./golden.yaml
```

`my-beacon.js` should `export default` a fully-configured Beacon instance.
