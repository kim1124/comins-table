# Styling

[문서 홈](../README.md) · [한글 가이드](README.md) · [English](../user/04-styling.md) · [크기](http://127.0.0.1:4002/examples/size) · [Theme](http://127.0.0.1:4002/examples/theme)

Table 전체 스타일은 `className`, `style`, `theme`로 제어한다. Row 스타일은 `rowProps`, column/cell 스타일은 `columns[].cell.props`로 둔다.

기본 CSS는 Header·Cell에 컴포넌트 범위의 `border-box`를 적용하므로 전역 CSS reset 없이도 설정 높이에 padding과 테두리가 포함된다. 빈 공간을 채우는 Cell은 padding을 제거해 viewport 높이 측정이 반복해서 증가하지 않도록 한다.

기본 스타일을 불러옵니다.

<!-- comins-doc-example: stylesheet -->
```ts
import "comins-table/styles.css";
```

<!-- comins-doc-example: styling-props -->
```tsx
<CominsTable
  className="example-table"
  columns={[
    {
      field: "name",
      header: { props: { className: "header-cell", title: "Name" } },
      label: "Name",
      cell: {
        props: {
          className: ({ row }) => (row.data.role === "Owner" ? "cell-owner" : undefined),
          style: { textAlign: "left" },
        },
      },
    },
  ]}
  data={data}
  getRowId={(row) => row.id}
  rowProps={{
    className: (row) => (row.role === "Owner" ? "row-owner" : undefined),
    disabled: (row) => row.locked === true,
    style: (row) => (row.active ? { background: "#2f0f5f" } : undefined),
  }}
  theme={{ density: "compact" }}
/>
```

`rowProps.disabled`는 해당 row의 row/cell interaction을 모두 차단한다.
`rowProps.style.background` 또는 `backgroundColor`를 지정하면 odd/even row 배경보다 우선해 실제 cell 배경까지 전달된다.
스타일링 예제는 COMINS 기본 mint 톤과 구분되도록 보라색 배경, 노란색 텍스트, serif/monospace font, 두꺼운 border를 함께 사용한다.

```css
.example-table .comins-table__td.cell-owner {
  background: #581c87;
  border-left: 4px solid #fbbf24;
  color: #fef3c7;
  font-family: Georgia, "Times New Roman", serif;
  font-weight: 900;
  text-transform: uppercase;
}

.example-table .row-owner > .comins-table__td {
  border-left: 4px solid #f43f5e;
  color: #fef08a;
  font-family: Georgia, "Times New Roman", serif;
  font-weight: 900;
  text-transform: uppercase;
}
```

## Theme

`comins-table/styles.css`는 기본 table shell과 theme override용 CSS custom properties를 포함한다.
1차 Theme API는 새 preset prop을 추가하지 않고 기존 `theme.className`, `theme.style`, `theme.density`를 사용한다.

<!-- comins-doc-example: theme-tokens -->
```tsx
<CominsTable
  columns={columns}
  data={data}
  theme={{
    className: "comins-table-theme--mint",
    style: {
      "--comins-table-row-height": "40px",
    } as React.CSSProperties,
  }}
/>
```

배포 CSS는 아래 샘플 theme class를 제공한다.

- `comins-table-theme--basic`
- `comins-table-theme--dark`
- `comins-table-theme--skyblue`
- `comins-table-theme--mint`
- `comins-table-theme--gray`
- `comins-table-theme--orange`
- `comins-table-theme--excel`

주요 override 변수는 아래와 같다.

- `--comins-table-accent`
- `--comins-table-accent-foreground`
- `--comins-table-accent-soft`
- `--comins-table-background`
- `--comins-table-border`
- `--comins-table-cell-border`
- `--comins-table-foreground`
- `--comins-table-group-row-background`
- `--comins-table-group-row-color`
- `--comins-table-header-background`
- `--comins-table-header-border`
- `--comins-table-header-color`
- `--comins-table-header-split-border`
- `--comins-table-row-border`
- `--comins-table-row-disabled-background`
- `--comins-table-row-disabled-color`
- `--comins-table-row-even-background`
- `--comins-table-row-odd-background`
- `--comins-table-row-selected-background`
- `--comins-table-scrollbar-corner`
- `--comins-table-scrollbar-thumb`
- `--comins-table-scrollbar-track`
- `--comins-table-range-background`
- `--comins-table-focus`

`tr` 높이는 virtualized row window 계산과 직접 연결된다.
동일한 고정 높이로 가상화할 때는 CSS의 `--comins-table-row-height`, `--comins-table-cell-height`와 `rowHeight` prop을 맞춘다. Row별 숫자 높이나 자동 높이는 `getRowHeight`로 지정하며 CSS 높이만으로 가상 배치를 변경하지 않는다. [Row 자동 높이](24-auto-row-height.md)를 참고한다.

`rowProps.disabled`가 `true`인 row는 `--comins-table-row-disabled-background`, `--comins-table-row-disabled-color`로 기본 비활성 스타일을 받는다. Row/cell별 커스텀 class나 style을 추가할 수 있지만, 비활성 row가 조작 불가 상태임을 시각적으로 구분할 수 있어야 한다.

Header Sort는 펼침/접힘과 같은 계열의 15px Chevron을 24px 아이콘 버튼에 사용합니다. Header/Row Group 원본은 중립색 점선 Placeholder, 유효 대상은 accent, 무효 대상은 danger 토큰을 사용합니다. 이동 미리보기는 두 테마 모두 surface와 foreground를 조합합니다. 모션 감소 설정에서는 Sort와 Group 펼침 전환을 끕니다. 상태와 토큰 기준은 패키지의 `DESIGN.md`를 참고합니다.

## 기본 Cell의 DOM 구조

0.2.4부터 Cell의 텍스트를 `td`에 바로 렌더링할 수 있으며, 이때 `td`에 `comins-table__td--plain-text` class가 붙습니다. Column에 `cell` 옵션이 없고, Table에 `getRowHeight`와 Cell·Row의 클릭·더블클릭·컨텍스트 메뉴 콜백이 모두 없을 때 적용됩니다. Tree Grid의 모든 Cell, 드래그할 수 있는 Row의 첫 번째 Cell, Row Detail을 켠 Table에서 모든 Row의 첫 번째 Cell, Fill Handle이 표시된 Cell은 제외합니다. 이 Cell들과 그 밖의 기본 텍스트 Cell에는 내부 `comins-table__cell-value` 요소가 그대로 있습니다. 사용자 정의 `cell.render`의 출력은 이 요소로 감싸지 않습니다. 옵션이 바뀌면 같은 Cell의 구조도 달라질 수 있습니다.

모든 Cell에 스타일을 적용하려면 `.comins-table__td`를 선택하거나 `cell.props`로 class를 지정합니다. 내부 요소가 항상 있다고 가정하지 않습니다.

## Excel theme

<!-- comins-doc-example: excel-theme -->
```tsx
<CominsTable columns={columns} data={data} theme={{ className: "comins-table-theme--excel" }} />
```

선택형 Excel 테마는 흰 행, 중립 회색 Header·격자, 초록색 선택·포커스 토큰을 사용합니다. 기존 배치·상호작용 API를 유지하며 수식 엔진, 행·열 번호, XLSX 출력 스타일은 추가하지 않습니다. 가상화 시 기존 `rowHeight`와 CSS 높이 계약을 유지합니다. Playground Theme에서 **Excel**을 선택해 확인할 수 있습니다.
