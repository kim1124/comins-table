// Localized card metadata copied from this repository React examples.
export const dataExamples = {
  "row-expand": [
    {
      "id": "row-expand-fixed",
      "ko": {
        "title": "제어형 고정 Detail 높이",
        "description": "expandedRowIds를 application state로 소유하며 모든 Detail에 정확한 240px fixed height를 적용합니다."
      },
      "en": {
        "title": "Controlled fixed Detail height",
        "description": "The application owns expandedRowIds and applies an exact 240px fixed height to every Detail."
      }
    },
    {
      "id": "row-expand-auto",
      "ko": {
        "title": "측정형 자동 Detail 높이",
        "description": ""
      },
      "en": {
        "title": "Measured automatic Detail height",
        "description": ""
      }
    },
    {
      "id": "row-expand-tall",
      "ko": {
        "title": "Viewport보다 큰 Detail",
        "description": "960px fixed Detail은 virtual owner Slot의 일부로 유지되며, inner control을 포함한 상태로 outer table viewport가 전체 높이를 연속해서 scroll합니다."
      },
      "en": {
        "title": "Detail taller than the viewport",
        "description": "The 960px fixed Detail remains part of the virtual owner Slot while the outer table viewport scrolls continuously through its full height and inner controls."
      }
    }
  ],
  "row-grouping": [
    {
      "id": "row-grouping-single",
      "ko": {
        "title": "Explicit Group 모델과 Drag",
        "description": "빈 Group을 포함한 controlled Group 배열이 실제 위치를 소유합니다. Group과 Row handle로 모델 순서를 변경할 수 있습니다."
      },
      "en": {
        "title": "Explicit Group model and Drag",
        "description": "A controlled Group array owns the actual positions, including empty Groups. Group and Row handles update the models."
      }
    },
    {
      "id": "row-grouping-nested",
      "ko": {
        "title": "Custom Group content/style과 Row Detail",
        "description": "Group shell, disclosure와 Drag handle은 Table이 유지하고 typed Row style과 custom content가 배경, label, count, aggregate와 업무 action을 렌더링합니다."
      },
      "en": {
        "title": "Custom Group content/style and Row Detail",
        "description": "The Table keeps the Group shell, disclosure, and Drag handle while typed Row styles and custom content render backgrounds, labels, counts, aggregates, and business actions."
      }
    },
    {
      "id": "row-grouping-virtual",
      "ko": {
        "title": "100000 Row 가상화",
        "description": "100000개 leaf를 explicit Group 하나에 배치합니다. Group을 펼쳐도 fixed-height virtual slot window만 DOM에 유지됩니다."
      },
      "en": {
        "title": "100000-row virtualization",
        "description": "Place 100000 leaves in one explicit Group. Expanding it keeps only the fixed-height virtual slot window in the DOM."
      }
    }
  ],
  "column-filtering": [
    {
      "id": "column-filtering-controlled",
      "ko": {
        "title": "Controlled Column Filtering",
        "description": "각 Header의 Filter 버튼에서 text, number, UTC 날짜와 boolean 조건을 편집합니다. 여러 Column 조건은 AND로 결합됩니다."
      },
      "en": {
        "title": "Controlled Column Filtering",
        "description": "Edit text, number, UTC date, and boolean conditions from each Header Filter button. Rules across Columns use AND."
      }
    },
    {
      "id": "column-filtering-grouping",
      "ko": {
        "title": "Row Grouping 결합",
        "description": "Empty는 처음부터 Row가 없는 그룹입니다. 필터 결과가 0개여도 그룹 위치와 헤더가 유지되는 동작을 확인합니다. 그룹 헤더는 이동할 수 있지만, 이 필터 예제에서는 Row Drag가 비활성화되어 Empty로 Row를 옮길 수 없습니다. 그룹 간 Row 이동은 Row Grouping 예제에서 확인합니다."
      },
      "en": {
        "title": "Row Grouping integration",
        "description": "Empty starts with no Rows and demonstrates that filtering preserves empty Group headers and positions. Group headers can move, but Row Drag is disabled in this filtering example, so Rows cannot be moved into Empty here. Use the Row Grouping example for moving Rows between Groups."
      }
    },
    {
      "id": "column-filtering-virtual",
      "ko": {
        "title": "100000 Row Filter 가상화",
        "description": "100000개 source Row를 Filter한 뒤에도 virtual DOM window를 제한합니다."
      },
      "en": {
        "title": "100000-row Filter virtualization",
        "description": "Keep the virtual DOM window bounded after filtering 100000 source Rows."
      }
    }
  ],
  "summary-row": [
    {
      "id": "summary-basic",
      "ko": {
        "title": "기본 집계",
        "description": "각 visible column에 count, sum, avg, max, min 기본 집계를 적용합니다."
      },
      "en": {
        "title": "Basic aggregation",
        "description": "Apply the built-in count, sum, avg, max, and min aggregations to visible columns."
      }
    },
    {
      "id": "summary-colspan",
      "ko": {
        "title": "컬럼 병합",
        "description": "첫 Summary cell이 다음 visible column까지 병합되며 이후 집계 cell은 정렬을 유지합니다."
      },
      "en": {
        "title": "Col Span",
        "description": "The first Summary cell spans the next visible column while subsequent aggregate cells keep alignment."
      }
    },
    {
      "id": "summary-format",
      "ko": {
        "title": "포맷",
        "description": "aggregate 결과를 format callback에서 통화, 소수점 또는 ReactNode로 변환합니다."
      },
      "en": {
        "title": "Format",
        "description": "Transform aggregate results into currency, decimals, or ReactNode values in a format callback."
      }
    },
    {
      "id": "summary-style",
      "ko": {
        "title": "스타일 / 클래스",
        "description": "Summary row와 개별 Summary cell에 className과 inline style을 적용합니다."
      },
      "en": {
        "title": "Style / Class",
        "description": "Apply className and inline styles to the Summary row and individual Summary cells."
      }
    }
  ],
  "tree-grid": [
    {
      "id": "tree-grid-basic",
      "ko": {
        "title": "기본 Tree Grid",
        "description": "defaultExpandAll의 기본값 true로 3개 Department, 9개 Team, 18개 Member를 모두 출력합니다."
      },
      "en": {
        "title": "Basic Tree Grid",
        "description": "With defaultExpandAll set to true, all 3 departments, 9 teams, and 18 members are displayed."
      }
    },
    {
      "id": "tree-grid-controls",
      "ko": {
        "title": "펼치기 / 접기",
        "description": "ref의 expand/fold는 node id 배열 또는 인수 생략으로 특정 node와 전체 branch를 제어합니다."
      },
      "en": {
        "title": "Expand / Fold",
        "description": "The ref expand/fold methods control selected nodes with an ID array or all branches when called without arguments."
      }
    },
    {
      "id": "tree-grid-style",
      "ko": {
        "title": "Tree Grid 스타일 / 클래스",
        "description": "Tree node의 item을 기준으로 rowProps className과 style을 적용합니다."
      },
      "en": {
        "title": "Tree Grid Style / Class",
        "description": "Apply rowProps className and style from each Tree node item."
      }
    },
    {
      "id": "tree-grid-components",
      "ko": {
        "title": "Tree Grid 컴포넌트 Cell",
        "description": "기존 checkbox와 select Component Cell이 Tree node.item을 동일한 payload와 immutable update로 처리합니다."
      },
      "en": {
        "title": "Tree Grid Component Cell",
        "description": "Existing checkbox and select Component Cells handle Tree node.item with the same payload and immutable update flow."
      }
    },
    {
      "id": "tree-grid-renderer",
      "ko": {
        "title": "Tree Grid 사용자 정의 Renderer",
        "description": "첫 번째 Tree Cell의 expander와 사용자 정의 React renderer를 함께 출력합니다."
      },
      "en": {
        "title": "Tree Grid Custom Renderer",
        "description": "Render the first Tree Cell expander together with a custom React renderer."
      }
    },
    {
      "id": "tree-grid-virtual",
      "ko": {
        "title": "Tree Grid 가상 Row",
        "description": "100 Department, 900 Team, 9,000 Member로 구성된 10,000 node를 fixed-height virtual row로 출력합니다."
      },
      "en": {
        "title": "Tree Grid Virtual Row",
        "description": "Render 10,000 nodes made up of 100 departments, 900 teams, and 9,000 members as fixed-height virtual rows."
      }
    }
  ],
  "export": [
    {
      "id": "export",
      "ko": {
        "title": "내보내기 헬퍼",
        "description": "exportCominsRowsToCsv와 exportCominsRowsToJson은 현재 data 배열과 Column value getter를 받아 dependency-free 문자열을 생성합니다."
      },
      "en": {
        "title": "Export Helper",
        "description": "exportCominsRowsToCsv and exportCominsRowsToJson generate dependency-free strings from the current data array and Column value getters."
      }
    },
    {
      "id": "csv-files",
      "ko": {
        "title": "CSV 파일 가져오기·내보내기",
        "description": "UTF-8 CSV(최대 1 MB)의 id,name,score 열을 사용합니다. ID는 고유해야 하며 이름과 숫자 점수가 필요합니다. 모든 행이 유효하면 현재 데이터를 교체합니다. 파일은 서버로 전송하지 않습니다."
      },
      "en": {
        "title": "CSV file import and export",
        "description": "Use a UTF-8 CSV (up to 1 MB) with id,name,score columns. IDs must be unique, with a name and numeric score. Valid files replace the current rows. Files are not sent to a server."
      }
    },
    {
      "id": "structured-export",
      "ko": {
        "title": "Tree·Group 내보내기",
        "description": "Tree는 접힌 자식까지 전체 노드를 내보냅니다. Group은 지정된 그룹 순서를 따르며 빈 그룹·제목·집계 행은 CSV에 추가하지 않습니다. 업무 열 뒤의 __ 관리 열을 확인하십시오."
      },
      "en": {
        "title": "Tree and Group export",
        "description": "Tree exports include collapsed descendants. Group exports follow explicit group order without empty-group, heading or aggregate rows. Inspect the __ management columns after the business columns."
      }
    }
  ],
  "pagination": [
    {
      "id": "pagination",
      "ko": {
        "title": "페이지네이션",
        "description": "pagination prop으로 현재 pageIndex와 pageSize를 전달하고, 외부 버튼에서 페이지 이동 상태를 제어합니다."
      },
      "en": {
        "title": "Pagination",
        "description": "Pass pageIndex and pageSize through pagination and control page movement with external buttons."
      }
    }
  ],
  "infinite-scroll": [
    {
      "id": "infinite-scroll",
      "ko": {
        "title": "무한 스크롤",
        "description": "소비자가 rows와 요청 상태를 소유하고, viewport 하단 근접 시 onLoadMore를 받아 원격 batch를 append합니다."
      },
      "en": {
        "title": "Infinite Scroll",
        "description": "The consumer owns rows and request state and appends a remote batch through onLoadMore near the bottom of the viewport."
      }
    }
  ],
  "lazy-load": [
    {
      "id": "lazy-load",
      "ko": {
        "title": "지연 로딩",
        "description": "1,000건의 예제 데이터를 100건씩 불러옵니다. 요청 지연과 취소를 포함한 비동기 로딩을 시뮬레이션하며, application이 data와 loading 상태를 관리합니다."
      },
      "en": {
        "title": "Lazy Load",
        "description": "Load 1,000 sample rows in batches of 100. This example simulates asynchronous loading with delay and cancellation; the application owns data and loading state."
      }
    }
  ],
  "viewport-datasource": [
    {
      "id": "viewport-datasource",
      "ko": {
        "title": "Viewport 데이터 조회",
        "description": "전체 1,000,000건 중 현재 화면 주변 구간만 조회합니다. Viewport는 Row Drag를 지원하지 않습니다. 일부 구간만 로드하므로 전체 순서 변경은 서버의 재정렬 및 재조회 처리가 필요합니다."
      },
      "en": {
        "title": "Viewport loading",
        "description": "Load only the current region from a million-row dataset. Viewport does not support Row Drag: reordering a partially loaded dataset requires server-side ordering and reloading."
      }
    }
  ],
  "cross-table-drag": [
    {
      "id": "cross-table-flat",
      "ko": {
        "title": "Flat Row Transfer",
        "description": "기존 Row Drag handle을 다른 Table의 Row 또는 빈 Body에 놓으면 Coordinator가 source/target의 atomic next model을 한 번 전달합니다. 중복 ID 기본값은 이동 거부입니다."
      },
      "en": {
        "title": "Flat Row Transfer",
        "description": "Drop an existing Row Drag handle on another Table row or empty body. The Coordinator emits one atomic source/target next model. Duplicate IDs reject by default."
      }
    },
    {
      "id": "cross-table-grouped",
      "ko": {
        "title": "Grouped Row / Group Transfer",
        "description": "Row는 다른 Group으로 이동할 수 있고 Group handle은 Group과 모든 member Row를 함께 이동합니다. 마지막 Row가 이동해도 source의 빈 Group은 유지됩니다."
      },
      "en": {
        "title": "Grouped Row / Group Transfer",
        "description": "Rows can move into another Group. A Group handle moves the Group and all member Rows together. Moving the last Row preserves the empty source Group."
      }
    }
  ],
  "visual-fill-handle": [
    {
      "id": "clipboard-edit",
      "ko": {
        "title": "외부 붙여넣기와 Fill Handle",
        "description": "아래 TSV를 복사하여 Cell에 붙여넣습니다. 두 값 원본은 column1·column2만 변경합니다. 끝의 탭은 빈 다음 셀이므로 해당 값을 지웁니다. column2는 숫자만 허용하며 column4와 5번째 Row는 보호됩니다. 범위 모서리를 드래그하면 패턴이 반복됩니다. 첫 번째와 마지막 Column은 고정되어 있으며 두꺼운 세로선은 고정 영역의 경계입니다."
      },
      "en": {
        "title": "External paste & Fill Handle",
        "description": "Copy the TSV below into a Cell. The two-value source updates only column1 and column2. A trailing tab represents an empty next cell and clears that value. column2 accepts numbers; column4 and the fifth Row are protected. Drag a range corner to repeat its pattern. The first and last Columns are pinned; the thicker vertical lines mark their boundaries."
      }
    }
  ]
} as const;
