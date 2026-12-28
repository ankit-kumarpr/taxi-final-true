import { useEffect, useImperativeHandle, useRef } from 'react'
import { Jodit } from 'jodit'
import 'jodit/esm/plugins/all.js'
import 'jodit/es2021/jodit.fat.min.css'
import { uploadBlogMedia } from '../../api/blogs'

const BUTTONS = [
  'undo', 'redo', '|',
  'paragraph', 'font', 'fontsize', 'lineHeight', '|',
  'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', '|',
  'brush', 'copyformat', 'eraser',
  '\n',
  'ul', 'ol', '|',
  'left', 'center', 'right', 'justify', '|',
  'outdent', 'indent', '|',
  'link', 'anchor', 'image', 'video', 'file', 'table', 'hr', 'symbols',
  '\n',
  'cut', 'copy', 'paste', 'selectall', '|',
  'find', 'spellcheck', 'speechRecognize', '|',
  'source', 'preview', 'print', 'fullsize',
]

async function uploadFiles(upload, formData, showProgress) {
  const files = [...formData.values()].filter((v) => v instanceof Blob)
  const items = []
  try {
    for (let i = 0; i < files.length; i += 1) {
      showProgress(Math.max(10, Math.round((i / files.length) * 100)))
      const json = await upload(files[i])
      items.push({ file: json.data.url, isImage: Boolean(json.data.isImage), name: json.data.name })
    }
    return { success: true, data: { baseurl: '', items } }
  } catch (err) {
    return { success: false, data: { messages: [err.message || 'Upload failed'] } }
  } finally {
    showProgress(100)
  }
}

export default function BlogEditor({
  ref,
  value = '',
  onChange,
  placeholder = 'Write the blog content…',
  upload = uploadBlogMedia,
}) {
  const hostRef = useRef(null)
  const editorRef = useRef(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)

  onChangeRef.current = onChange
  valueRef.current = value

  useImperativeHandle(ref, () => ({
    getValue: () => {
      const editor = editorRef.current
      if (!editor) return valueRef.current || ''
      if (!editor.isEditorMode()) {
        const mirror = editor.container.querySelector('.jodit-source__mirror')
        if (mirror) return mirror.value
      }
      return editor.value
    },
  }), [])

  useEffect(() => {
    const host = hostRef.current
    const textarea = document.createElement('textarea')
    textarea.value = valueRef.current || ''
    host.appendChild(textarea)

    const editor = Jodit.make(textarea, {
      placeholder,
      buttons: BUTTONS,
      toolbarAdaptive: false,
      toolbarButtonSize: 'small',
      toolbarSticky: false,
      minHeight: 520,
      maxHeight: 900,
      allowResizeY: true,
      zIndex: 100,
      language: 'en',
      showCharsCounter: true,
      showWordsCounter: true,
      showXPathInStatusbar: true,
      hidePoweredByJodit: true,
      sourceEditor: 'area',
      beautifyHTML: false,
      askBeforePasteHTML: false,
      askBeforePasteFromWord: false,
      defaultActionOnPaste: 'insert_as_html',
      disablePlugins: ['ai-assistant', 'about', 'classSpan'],
      controls: {
        paragraph: {
          list: {
            p: 'Paragraph',
            h1: 'Heading 1',
            h2: 'Heading 2',
            h3: 'Heading 3',
            h4: 'Heading 4',
            h5: 'Heading 5',
            h6: 'Heading 6',
            blockquote: 'Quote',
            pre: 'Code',
          },
        },
      },
      video: {
        parseUrlToVideoEmbed: (url, opts) =>
          Jodit.defaultOptions.video
            .parseUrlToVideoEmbed(url, opts)
            .replace(/src="(http:)?\/\//i, 'src="https://'),
      },
      uploader: {
        url: '/admin/blogs/upload',
        customUploadFunction: (formData, showProgress) => uploadFiles(upload, formData, showProgress),
        imagesExtensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'],
        promptOnExists: false,
      },
      events: {
        change: (html) => onChangeRef.current?.(html),
      },
    })
    editorRef.current = editor

    return () => {
      editorRef.current = null
      editor.destruct()
      host.innerHTML = ''
    }
  }, [placeholder, upload])

  return <div ref={hostRef} className="blog-editor" />
}
