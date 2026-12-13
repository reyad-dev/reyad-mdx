# رحلة إعداد تقرير

[انتقل إلى توزيع الوقت](#توزيع-الوقت) · [دليل Markdown](https://www.markdownguide.org/basic-syntax/)

## خطوات العمل

```mermaid
flowchart TD
    A["جمع البيانات"] --> B["تحليل النتائج"]
    B --> C{"هل الأرقام دقيقة؟"}
    C -->|نعم| D["نشر التقرير"]
    C -->|لا| A
    classDef done fill:#dcfce7,stroke:#15803d,color:#14532d
    class D done
```

## توزيع الوقت

مثال لفريق خصّص 20 ساعة للتقرير.

```mermaid
pie showData
    title ساعات العمل
    "جمع البيانات" : 8
    "التحليل" : 6
    "المراجعة" : 4
    "النشر" : 2
```

## نسبة الإنجاز

<svg viewBox="0 0 620 118" xmlns="http://www.w3.org/2000/svg">
  <rect width="620" height="118" rx="18" fill="#132a3e"/>
  <text x="590" y="44" fill="white" text-anchor="end" font-size="23" font-family="Tahoma, sans-serif">ساعات العمل المنجزة</text>
  <text x="30" y="45" fill="#5eead4" font-size="29" font-family="Arial" font-weight="bold">70%</text>
  <rect x="30" y="69" width="560" height="16" rx="8" fill="#365065"/>
  <rect x="198" y="69" width="392" height="16" rx="8" fill="#5eead4"/>
</svg>

| البند | الساعات |
| --- | ---: |
| المنجز | 14 |
| المتبقي | 6 |

[العودة للبداية](#رحلة-إعداد-تقرير)
