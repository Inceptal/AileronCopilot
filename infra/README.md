# Azure deployment

## Resources

Create the following in one Azure region:

1. Azure Container Registry
2. Azure Container Apps Environment
3. Azure Database for PostgreSQL Flexible Server with the `vector` extension allowlisted and enabled
4. Azure Key Vault for AWS credentials and database credentials

Build the image, push it to Container Registry, then replace all `<placeholders>` in `containerapp.yaml` and deploy it through Azure CLI or your chosen infrastructure pipeline.

## Bedrock access

For the hackathon, use a dedicated AWS IAM user or role with only `bedrock:InvokeModel` and `bedrock:Converse` for the selected Titan and Claude models. Store credentials as Container App secrets, not in source control.

For a pilot, replace static AWS credentials with an approved workload-identity approach and review the Azure-to-AWS data path with the airline security team.
