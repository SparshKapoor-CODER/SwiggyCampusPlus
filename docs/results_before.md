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

        DIET      0.982     0.812     0.889       138
        DISH      0.567     0.727     0.637      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.855     0.996     0.920       516
        REST      0.542     0.762     0.633       349

   micro avg      0.686     0.830     0.751      2680
   macro avg      0.789     0.859     0.816      2680
weighted avg      0.707     0.830     0.760      2680
```

## dev (1000 queries): model 2 CRF
```
              precision    recall  f1-score   support

        DIET      0.982     0.812     0.889       138
        DISH      0.769     0.964     0.856      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.849     1.000     0.918       516
        REST      0.994     0.986     0.990       349

   micro avg      0.849     0.972     0.906      2680
   macro avg      0.919     0.952     0.931      2680
weighted avg      0.860     0.972     0.909      2680
```

## dev (1000 queries): model 2 CRF without gazetteer
```
              precision    recall  f1-score   support

        DIET      0.292     0.609     0.394       138
        DISH      0.550     0.729     0.627      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.815     1.000     0.898       516
        REST      0.991     0.991     0.991       349

   micro avg      0.679     0.851     0.755      2680
   macro avg      0.730     0.866     0.782      2680
weighted avg      0.714     0.851     0.772      2680
```

## dev (1000 queries): model 3 BiLSTM-CRF
```
              precision    recall  f1-score   support

        DIET      0.614     0.449     0.519       138
        DISH      0.544     0.724     0.621      1265
       PRICE      0.993     1.000     0.996       412
         QTY      0.849     1.000     0.918       516
        REST      0.555     0.986     0.710       349

   micro avg      0.656     0.840     0.737      2680
   macro avg      0.711     0.832     0.753      2680
weighted avg      0.677     0.840     0.742      2680
```

## dev (1000 queries): model 3 without CRF
```
              precision    recall  f1-score   support

        DIET      0.597     0.268     0.370       138
        DISH      0.454     0.665     0.540      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.849     1.000     0.918       516
        REST      0.820     0.991     0.898       349

   micro avg      0.641     0.803     0.713      2680
   macro avg      0.744     0.785     0.745      2680
weighted avg      0.669     0.803     0.721      2680
```

## dev (1000 queries): model 3 without BPE
```
              precision    recall  f1-score   support

        DIET      0.848     0.688     0.760       138
        DISH      0.556     0.704     0.622      1265
       PRICE      0.803     0.939     0.866       412
         QTY      0.789     0.853     0.819       516
        REST      0.763     0.840     0.799       349

   micro avg      0.671     0.786     0.724      2680
   macro avg      0.752     0.805     0.773      2680
weighted avg      0.681     0.786     0.727      2680
```

## dev (1000 queries): model 3 without word2vec
```
              precision    recall  f1-score   support

        DIET      0.933     0.812     0.868       138
        DISH      0.472     0.739     0.576      1265
       PRICE      1.000     1.000     1.000       412
         QTY      0.973     0.990     0.982       516
        REST      0.789     0.943     0.859       349

   micro avg      0.666     0.858     0.750      2680
   macro avg      0.834     0.897     0.857      2680
weighted avg      0.715     0.858     0.771      2680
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

        DIET      0.000     0.000     0.000         0
        DISH      0.532     0.625     0.575      1628
       PRICE      0.000     0.000     0.000         0
         QTY      0.831     1.000     0.908        74
        REST      0.978     1.000     0.989       306

   micro avg      0.601     0.696     0.645      2008
   macro avg      0.468     0.525     0.494      2008
weighted avg      0.611     0.696     0.650      2008
```

## coverage (1361 queries): model 2 CRF
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.635     0.769     0.695      1628
         QTY      1.000     1.000     1.000        74
        REST      1.000     1.000     1.000       306

   micro avg      0.692     0.813     0.748      2008
   macro avg      0.659     0.692     0.674      2008
weighted avg      0.704     0.813     0.753      2008
```

## coverage (1361 queries): model 2 CRF without gazetteer
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.561     0.729     0.634      1628
       PRICE      0.000     0.000     0.000         0
         QTY      0.617     1.000     0.763        74
        REST      1.000     1.000     1.000       306

   micro avg      0.610     0.780     0.685      2008
   macro avg      0.436     0.546     0.479      2008
weighted avg      0.630     0.780     0.695      2008
```

## coverage (1361 queries): model 3 BiLSTM-CRF
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.662     0.887     0.758      1628
         QTY      0.831     1.000     0.908        74
        REST      0.391     1.000     0.562       306

   micro avg      0.595     0.908     0.719      2008
   macro avg      0.471     0.722     0.557      2008
weighted avg      0.627     0.908     0.734      2008
```

## coverage (1361 queries): model 3 without CRF
```
              precision    recall  f1-score   support

        DISH      0.600     0.805     0.687      1628
         QTY      0.831     1.000     0.908        74
        REST      0.702     1.000     0.825       306

   micro avg      0.624     0.842     0.717      2008
   macro avg      0.711     0.935     0.807      2008
weighted avg      0.624     0.842     0.716      2008
```

## coverage (1361 queries): model 3 without BPE
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.790     0.891     0.837      1628
       PRICE      0.000     0.000     0.000         0
         QTY      0.261     1.000     0.415        74
        REST      0.640     1.000     0.781       306

   micro avg      0.702     0.911     0.793      2008
   macro avg      0.338     0.578     0.407      2008
weighted avg      0.748     0.911     0.813      2008
```

## coverage (1361 queries): model 3 without word2vec
```
              precision    recall  f1-score   support

        DIET      0.000     0.000     0.000         0
        DISH      0.591     0.885     0.709      1628
         QTY      0.685     1.000     0.813        74
        REST      0.712     1.000     0.832       306

   micro avg      0.609     0.907     0.729      2008
   macro avg      0.497     0.721     0.588      2008
weighted avg      0.613     0.907     0.731      2008
```

## gold: no data yet
