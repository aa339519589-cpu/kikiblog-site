# Kiki Blog 发布

只更新现有的 kikiblog 服务。使用已有 Google Cloud 授权的 Antigravity 网页远程环境，在 Overview 里打开 Terminal，直接在其中运行 gcloud，不需要云端聊天模型。保持 Starter Tier、现有区域、访问方式与自定义网址。没有免费授权则停止。不要开启计费、修改 IAM 或更换域名。

1. 在独立工作目录检出明确的提交，确认是 aa339519589-cpu/kikiblog-site。服务所需文件已随仓库提供，直接上传，勿带本地凭据。更新文章通常只需将目录推到 main。
2. 沿用原插件的已授权会话执行以下步骤。免费 Firestore Native 库 ID 是 kikiblog，已有免费硬限额及拒绝客户端直接访问的规则。沿用运行身份的 ADC，勿在浏览器放管理凭据。
3. 查看 Ready 和实际承载流量的修订。自定义域名使用 [edition.json](https://kikiblog.cloud.run/edition.json) 核对修订及目录摘要。

```sh
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy kikiblog \
  --project=red-vent-0f6vf --billing-project=red-vent-0f6vf \
  --region=us-east1 --source . --no-build --base-image=nodejs22 --run-upload \
  --allow-unauthenticated --labels=managed-by=antigravity --max=1 --no-cpu-boost --quiet
```

回退代码时按以上流程部署兼容现有信箱公钥与数据格式的旧提交。文章目录单独通过 Git 版本维护。不得以替换密钥的方式重置通信。
