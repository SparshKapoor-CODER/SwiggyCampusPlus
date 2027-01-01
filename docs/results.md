# Tagging results (entity level, seqeval)

## dev (1000 queries): model 0 gazetteer + regex
```
              precision    recall  f1-score   support

        DIET      0.978     0.971     0.975       138
        DISH      0.952     0.923     0.937      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.849     1.000     0.918       516
        REST      0.988     0.943     0.965       349

   micro avg      0.942     0.955     0.948      2680
   macro avg      0.953     0.967     0.959      2680
weighted avg      0.945     0.955     0.949      2680
```

## dev (1000 queries): model 1 HMM + Viterbi
```
              precision    recall  f1-score   support

        DIET      0.949     0.812     0.875       138
        DISH      0.634     0.801     0.708      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.855     0.996     0.920       516
        REST      0.777     0.768     0.772       349

   micro avg      0.754     0.865     0.806      2680
   macro avg      0.843     0.875     0.855      2680
weighted avg      0.768     0.865     0.811      2680
```

## dev (1000 queries): model 2 CRF
```
              precision    recall  f1-score   support

        DIET      0.993     1.000     0.996       138
        DISH      0.854     0.989     0.916      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.849     1.000     0.918       516
        REST      1.000     0.991     0.996       349

   micro avg      0.897     0.994     0.943      2680
   macro avg      0.939     0.996     0.965      2680
weighted avg      0.902     0.994     0.944      2680
```

## dev (1000 queries): model 2 CRF without gazetteer
```
              precision    recall  f1-score   support

        DIET      0.457     0.993     0.626       138
        DISH      0.686     0.779     0.730      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.846     1.000     0.917       516
        REST      1.000     1.000     1.000       349

   micro avg      0.772     0.896     0.829      2680
   macro avg      0.798     0.954     0.854      2680
weighted avg      0.794     0.896     0.837      2680
```

## dev (1000 queries): model 3 BiLSTM-CRF
```
              precision    recall  f1-score   support

        DIET      1.000     0.841     0.913       138
        DISH      0.549     0.772     0.641      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.901     1.000     0.948       516
        REST      1.000     0.997     0.999       349

   micro avg      0.734     0.884     0.802      2680
   macro avg      0.890     0.922     0.900      2680
weighted avg      0.768     0.884     0.816      2680
```

## dev (1000 queries): model 3 without CRF
```
              precision    recall  f1-score   support

        DIET      0.981     0.761     0.857       138
        DISH      0.547     0.742     0.630      1265
       PRICE      0.763     1.000     0.866       412
         QTY      0.987     0.899     0.941       516
        REST      0.994     0.989     0.991       349

   micro avg      0.712     0.845     0.773      2680
   macro avg      0.855     0.878     0.857      2680
weighted avg      0.746     0.845     0.785      2680
```

## dev (1000 queries): model 3 without BPE
```
              precision    recall  f1-score   support

        DIET      0.900     0.522     0.661       138
        DISH      0.583     0.635     0.608      1265
       PRICE      0.979     1.000     0.989       412
         QTY      0.718     0.888     0.794       516
        REST      0.816     0.828     0.822       349

   micro avg      0.709     0.759     0.733      2680
   macro avg      0.799     0.774     0.775      2680
weighted avg      0.717     0.759     0.733      2680
```

## dev (1000 queries): model 3 without word2vec
```
              precision    recall  f1-score   support

        DIET      0.991     0.812     0.892       138
        DISH      0.619     0.853     0.718      1265
       PRICE      0.967     0.995     0.981       412
         QTY      0.996     0.963     0.979       516
        REST      0.945     0.989     0.966       349

   micro avg      0.777     0.912     0.839      2680
   macro avg      0.904     0.922     0.907      2680
weighted avg      0.807     0.912     0.850      2680
```

## coverage (1361 queries): model 0 gazetteer + regex
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.973     0.942     0.957      1628
         QTY      1.000     1.000     1.000        74
        REST      1.000     1.000     1.000       306

   micro avg      0.975     0.953     0.964      2008
   macro avg      0.743     0.736     0.739      2008
weighted avg      0.978     0.953     0.965      2008
```

## coverage (1361 queries): model 1 HMM + Viterbi
```
              precision    recall  f1-score   support

        DISH      0.921     0.962     0.941      1628
       PRICE      0.000     0.000     0.000         0
         QTY      0.841     1.000     0.914        74
        REST      0.975     1.000     0.987       306

   micro avg      0.925     0.969     0.946      2008
   macro avg      0.684     0.740     0.710      2008
weighted avg      0.926     0.969     0.947      2008
```

## coverage (1361 queries): model 2 CRF
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.987     0.986     0.987      1628
         QTY      1.000     1.000     1.000        74
        REST      1.000     1.000     1.000       306

   micro avg      0.988     0.989     0.989      2008
   macro avg      0.747     0.747     0.747      2008
weighted avg      0.990     0.989     0.989      2008
```

## coverage (1361 queries): model 2 CRF without gazetteer
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.952     0.967     0.960      1628
         QTY      0.961     1.000     0.980        74
        REST      1.000     1.000     1.000       306

   micro avg      0.959     0.974     0.966      2008
   macro avg      0.728     0.742     0.735      2008
weighted avg      0.960     0.974     0.967      2008
```

## coverage (1361 queries): model 3 BiLSTM-CRF
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.947     0.971     0.959      1628
         QTY      0.987     1.000     0.993        74
        REST      1.000     1.000     1.000       306

   micro avg      0.955     0.976     0.966      2008
   macro avg      0.733     0.743     0.738      2008
weighted avg      0.957     0.976     0.966      2008
```

## coverage (1361 queries): model 3 without CRF
```
              precision    recall  f1-score   support

        DISH      0.963     0.980     0.972      1628
         QTY      1.000     1.000     1.000        74
        REST      1.000     1.000     1.000       306

   micro avg      0.970     0.984     0.977      2008
   macro avg      0.988     0.993     0.991      2008
weighted avg      0.970     0.984     0.977      2008
```

## coverage (1361 queries): model 3 without BPE
```
              precision    recall  f1-score   support

        DISH      0.961     0.969     0.965      1628
         QTY      0.925     1.000     0.961        74
        REST      1.000     1.000     1.000       306

   micro avg      0.965     0.975     0.970      2008
   macro avg      0.962     0.990     0.975      2008
weighted avg      0.966     0.975     0.970      2008
```

## coverage (1361 queries): model 3 without word2vec
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.970     0.979     0.974      1628
         QTY      1.000     1.000     1.000        74
        REST      0.997     1.000     0.998       306

   micro avg      0.974     0.983     0.979      2008
   macro avg      0.742     0.745     0.743      2008
weighted avg      0.975     0.983     0.979      2008
```

## gold: no data yet
