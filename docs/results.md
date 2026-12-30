# Tagging results (entity level, seqeval)

## dev (1000 queries): model 0 gazetteer + regex
```
              precision    recall  f1-score   support

        DIET      0.978     0.978     0.978       136
        DISH      0.955     0.922     0.938      1300
       PRICE      1.000     1.000     1.000       428
         QTY      0.846     1.000     0.917       529
        REST      0.987     0.938     0.962       322

   micro avg      0.942     0.954     0.948      2715
   macro avg      0.953     0.968     0.959      2715
weighted avg      0.946     0.954     0.949      2715
```

## dev (1000 queries): model 1 HMM + Viterbi
```
              precision    recall  f1-score   support

        DIET      1.000     0.809     0.894       136
        DISH      0.494     0.678     0.571      1300
       PRICE      0.780     1.000     0.876       428
         QTY      0.855     0.983     0.915       529
        REST      0.801     0.786     0.793       322

   micro avg      0.651     0.807     0.721      2715
   macro avg      0.786     0.851     0.810      2715
weighted avg      0.671     0.807     0.729      2715
```

## dev (1000 queries): model 2 CRF
```
              precision    recall  f1-score   support

        DIET      0.965     0.801     0.876       136
        DISH      0.757     0.932     0.835      1300
       PRICE      1.000     1.000     1.000       428
         QTY      0.846     1.000     0.917       529
        REST      1.000     0.988     0.994       322

   micro avg      0.842     0.956     0.895      2715
   macro avg      0.914     0.944     0.924      2715
weighted avg      0.852     0.956     0.898      2715
```

## dev (1000 queries): model 2 CRF without gazetteer
```
              precision    recall  f1-score   support

        DIET      0.406     0.809     0.541       136
        DISH      0.487     0.697     0.573      1300
       PRICE      0.932     1.000     0.965       428
         QTY      0.819     1.000     0.900       529
        REST      1.000     1.000     1.000       322

   micro avg      0.645     0.845     0.732      2715
   macro avg      0.729     0.901     0.796      2715
weighted avg      0.679     0.845     0.748      2715
```

## gold: no data yet
